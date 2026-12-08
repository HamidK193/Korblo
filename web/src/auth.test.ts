import { describe, expect, it } from "vitest";
import {
  RESEND_COOLDOWN_SECONDS,
  accountInitial,
  authErrorMessage,
  authReducer,
  deleteAccountFlow,
  initialAuthState,
  isValidEmail,
  normalizeOtp,
  providerSignInFlow,
  restoreSessionFlow,
  secondsUntilResend,
  visibleProviders,
  sendCodeFlow,
  signOutFlow,
  verifyCodeFlow,
  type AuthAction,
  type AuthService,
  type AuthState,
  type AuthUser
} from "./auth";

const NOW = 1_000_000;
const user: AuthUser = { id: "user-1", email: "anna@example.com" };

// Ersatzdienst ohne Netz; zeichnet Aufrufe auf, verschickt nie eine Mail.
function fakeService(options: {
  sendError?: unknown; verifyError?: unknown; signOutError?: unknown; deleteError?: unknown;
  oauthError?: unknown; redirectError?: unknown; redirectUser?: AuthUser;
} = {}) {
  let current: AuthUser | null = null;
  const calls: string[] = [];
  const service: AuthService = {
    async currentUser() {
      return current;
    },
    onUserChange() {
      return () => undefined;
    },
    async sendCode(email) {
      calls.push(`send:${email}`);
      if (options.sendError) throw options.sendError;
    },
    async verifyCode(email, code) {
      calls.push(`verify:${email}:${code}`);
      if (options.verifyError) throw options.verifyError;
      current = { id: "user-1", email };
    },
    async signOut() {
      calls.push("sign-out");
      if (options.signOutError) throw options.signOutError;
      current = null;
    },
    async providers() {
      return ["google", "apple"];
    },
    async signInWithProvider(provider) {
      calls.push(`oauth:${provider}`);
      if (options.oauthError) throw options.oauthError;
    },
    async completeRedirect() {
      if (options.redirectError) throw options.redirectError;
      if (!options.redirectUser) return false;
      current = options.redirectUser;
      return true;
    },
    async deleteAccount() {
      calls.push("delete");
      if (options.deleteError) throw options.deleteError;
      current = null;
    }
  };
  return { service, calls };
}

function recorder(start: AuthState) {
  let state = start;
  const dispatch = (action: AuthAction) => {
    state = authReducer(state, action);
  };
  return { dispatch, get state() { return state; } };
}

describe("Anmeldezustand", () => {
  it("startet ohne Sitzung als abgemeldet und ohne Server als nicht verfügbar", () => {
    const signedOut = authReducer(initialAuthState(true), { type: "session", user: null });
    expect(signedOut).toMatchObject({ phase: "signed-out", user: null, pending: null, error: null });

    const unavailable = initialAuthState(false);
    expect(unavailable.phase).toBe("unavailable");
    expect(authReducer(unavailable, { type: "session", user })).toBe(unavailable);
  });

  it("merkt sich nach „Code senden“ die Adresse und die Wartezeit für einen neuen Code", () => {
    let state = authReducer(initialAuthState(true), { type: "session", user: null });
    state = authReducer(state, { type: "start", task: "send" });
    expect(state.pending).toBe("send");
    state = authReducer(state, { type: "code-sent", email: "anna@example.com", now: NOW });
    expect(state).toMatchObject({ phase: "code-sent", email: "anna@example.com", pending: null, error: null });
    expect(secondsUntilResend(state, NOW, "anna@example.com")).toBe(RESEND_COOLDOWN_SECONDS);
    expect(secondsUntilResend(state, NOW + 45_500, "Anna@Example.com ")).toBe(15);
    expect(secondsUntilResend(state, NOW + 61_000, "anna@example.com")).toBe(0);
    // Eine andere Adresse (z. B. nach einem Tippfehler) muss nicht warten.
    expect(secondsUntilResend(state, NOW, "ben@example.com")).toBe(0);
  });

  it("bleibt beim Warten auf den Code, auch wenn „keine Sitzung“ gemeldet wird", () => {
    const sent = authReducer(initialAuthState(true), { type: "code-sent", email: "anna@example.com", now: NOW });
    expect(authReducer(sent, { type: "session", user: null })).toBe(sent);
  });

  it("ist nach der Sitzung angemeldet und vergisst die eingegebene Adresse", () => {
    const sent = authReducer(initialAuthState(true), { type: "code-sent", email: "anna@example.com", now: NOW });
    const signedIn = authReducer(sent, { type: "session", user });
    expect(signedIn).toMatchObject({ phase: "signed-in", user, email: "", error: null, pending: null });
  });

  it("ist nach dem Abmelden wieder abgemeldet, ohne Konto und ohne Fehler", () => {
    const signedIn = authReducer(initialAuthState(true), { type: "session", user });
    const signedOut = authReducer(authReducer(signedIn, { type: "start", task: "sign-out" }), { type: "signed-out" });
    expect(signedOut).toMatchObject({ phase: "signed-out", user: null, email: "", pending: null, error: null });
  });

  it("geht mit „Andere Adresse“ zurück zur Eingabe", () => {
    const sent = authReducer(initialAuthState(true), { type: "code-sent", email: "anna@example.com", now: NOW });
    expect(authReducer(sent, { type: "change-email" })).toMatchObject({ phase: "signed-out", email: "anna@example.com" });
  });
});

describe("Anmeldeablauf mit Ersatzdienst", () => {
  it("abgemeldet → Code gesendet → angemeldet → abgemeldet", async () => {
    const { service, calls } = fakeService();
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));

    expect(await sendCodeFlow(service, flow.dispatch, "  anna@example.com ", () => NOW)).toBe(true);
    expect(flow.state).toMatchObject({ phase: "code-sent", email: "anna@example.com" });

    expect(await verifyCodeFlow(service, flow.dispatch, flow.state.email, "12 34 56")).toBe(true);
    expect(flow.state).toMatchObject({ phase: "signed-in", user: { id: "user-1", email: "anna@example.com" } });

    expect(await signOutFlow(service, flow.dispatch)).toBe(true);
    expect(flow.state).toMatchObject({ phase: "signed-out", user: null });
    expect(calls).toEqual(["send:anna@example.com", "verify:anna@example.com:123456", "sign-out"]);
  });

  it("schickt bei ungültiger Adresse oder unvollständigem Code nichts", async () => {
    const { service, calls } = fakeService();
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));
    expect(await sendCodeFlow(service, flow.dispatch, "anna@", () => NOW)).toBe(false);
    expect(flow.state.error).toMatch(/gültige E-Mail-Adresse/);
    expect(await verifyCodeFlow(service, flow.dispatch, "anna@example.com", "123")).toBe(false);
    expect(flow.state.error).toBe("Der Code hat 6 Ziffern.");
    expect(calls).toEqual([]);
  });

  it("meldet ein Mail-Limit freundlich und sperrt „erneut senden“ für die genannte Zeit", async () => {
    const { service } = fakeService({
      sendError: { status: 429, code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 42 seconds." }
    });
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));
    expect(await sendCodeFlow(service, flow.dispatch, "anna@example.com", () => NOW)).toBe(false);
    expect(flow.state.phase).toBe("signed-out");
    expect(flow.state.error).toBe("Bitte warte noch 42 Sekunden, bevor du einen neuen Code anforderst.");
    expect(secondsUntilResend(flow.state, NOW, "anna@example.com")).toBe(42);
    expect(secondsUntilResend(flow.state, NOW, "ben@example.com")).toBe(0);
  });

  it("sperrt beim allgemeinen Mail-Limit alle Adressen, auch nach dem Abmelden", async () => {
    const { service } = fakeService({ sendError: { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" } });
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));
    await sendCodeFlow(service, flow.dispatch, "anna@example.com", () => NOW);
    expect(secondsUntilResend(flow.state, NOW, "ben@example.com")).toBe(RESEND_COOLDOWN_SECONDS);
  });

  it("lässt nach dem Abmelden eine neue Adresse sofort zu", () => {
    let state = authReducer(initialAuthState(true), { type: "code-sent", email: "anna@example.com", now: NOW });
    state = authReducer(authReducer(state, { type: "session", user }), { type: "signed-out" });
    expect(secondsUntilResend(state, NOW + 1_000, "")).toBe(0);
    expect(secondsUntilResend(state, NOW + 1_000, "ben@example.com")).toBe(0);
  });

  it("bleibt bei falschem Code im Code-Schritt", async () => {
    const { service } = fakeService({ verifyError: { status: 403, code: "otp_expired", message: "Token has expired or is invalid" } });
    const flow = recorder(authReducer(initialAuthState(true), { type: "code-sent", email: "anna@example.com", now: NOW }));
    expect(await verifyCodeFlow(service, flow.dispatch, flow.state.email, "000000")).toBe(false);
    expect(flow.state).toMatchObject({ phase: "code-sent", pending: null });
    expect(flow.state.error).toMatch(/stimmt nicht oder ist abgelaufen/);
  });

  it("bleibt angemeldet, wenn das Abmelden scheitert", async () => {
    const { service } = fakeService({ signOutError: { name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 } });
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user }));
    expect(await signOutFlow(service, flow.dispatch)).toBe(false);
    expect(flow.state).toMatchObject({ phase: "signed-in", user, pending: null });
    expect(flow.state.error).toMatch(/Keine Verbindung/);
  });

  it("löscht das Konto und meldet ab", async () => {
    const { service, calls } = fakeService();
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user }));
    expect(await deleteAccountFlow(service, flow.dispatch)).toBe(true);
    expect(flow.state).toMatchObject({ phase: "signed-out", user: null, pending: null });
    expect(calls).toEqual(["delete"]);
  });

  it("bleibt angemeldet und nennt den Support, wenn das Löschen scheitert", async () => {
    const { service } = fakeService({ deleteError: { code: "P0001", message: "internal error" } });
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user }));
    expect(await deleteAccountFlow(service, flow.dispatch)).toBe(false);
    expect(flow.state).toMatchObject({ phase: "signed-in", user, pending: null });
    expect(flow.state.error).toMatch(/support@korblo.de/);
  });
});

describe("Fehlertexte und Eingaben", () => {
  it("übersetzt das allgemeine Mail-Limit (30 pro Stunde) ohne Sekundenangabe", () => {
    expect(authErrorMessage({ status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" }, "send"))
      .toEqual({ text: expect.stringContaining("spätestens in einer Stunde"), retryAfterSeconds: RESEND_COOLDOWN_SECONDS, cooldown: "all" });
  });

  it("zeigt nie die Rohmeldung des Servers", () => {
    const text = authErrorMessage({ status: 500, message: "internal: token=abc" }, "send").text;
    expect(text).not.toContain("token");
    expect(authErrorMessage({ code: "email_address_invalid", status: 400 }, "send").text).toMatch(/Schreibweise/);
  });

  it("prüft Adressen und Codes", () => {
    expect(isValidEmail("anna@example.com")).toBe(true);
    expect(isValidEmail(" anna.b@mail.example.de ")).toBe(true);
    expect(isValidEmail("anna@example")).toBe(false);
    expect(isValidEmail("anna example@x.de")).toBe(false);
    expect(normalizeOtp("12-34 56 78")).toBe("123456");
  });

  it("nimmt den ersten Buchstaben der Adresse für den Avatar", () => {
    expect(accountInitial(user)).toBe("A");
    expect(accountInitial({ id: "x", email: null })).toBe("K");
  });
});

describe("Anmeldung mit Google und Apple", () => {
  it("leitet zum Anbieter weiter und hält die Knöpfe bis dahin gesperrt", async () => {
    const { service, calls } = fakeService();
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));
    expect(await providerSignInFlow(service, flow.dispatch, "google")).toBe(true);
    expect(calls).toEqual(["oauth:google"]);
    expect(flow.state.pending).toBe("oauth");
  });

  it("zeigt einen verständlichen Fehler, wenn der Anbieter aus ist", async () => {
    const { service } = fakeService({ oauthError: { status: 400, message: "Unsupported provider: provider is not enabled" } });
    const flow = recorder(authReducer(initialAuthState(true), { type: "session", user: null }));
    expect(await providerSignInFlow(service, flow.dispatch, "apple")).toBe(false);
    expect(flow.state.pending).toBeNull();
    expect(flow.state.error).toBe("Diese Anmeldeart ist gerade nicht verfügbar. Bitte wähle einen anderen Weg.");
  });

  it("übernimmt nach der Rückkehr die neue Sitzung", async () => {
    const { service } = fakeService({ redirectUser: user });
    const flow = recorder(initialAuthState(true));
    await restoreSessionFlow(service, flow.dispatch);
    expect(flow.state.phase).toBe("signed-in");
    expect(flow.state.user).toEqual(user);
  });

  it("meldet einen Abbruch beim Anbieter und bleibt abgemeldet", async () => {
    const { service } = fakeService({ redirectError: { code: "access_denied", message: "The user denied the request" } });
    const flow = recorder(initialAuthState(true));
    await restoreSessionFlow(service, flow.dispatch);
    expect(flow.state.phase).toBe("signed-out");
    expect(flow.state.error).toContain("abgebrochen");
  });

  it("zeigt Apple im Browser erst, wenn es eingerichtet ist; Apple steht vor Google", () => {
    expect(visibleProviders(["google", "apple"], false)).toEqual(["google"]);
    expect(visibleProviders(["google", "apple"], true)).toEqual(["apple", "google"]);
    expect(visibleProviders([], true)).toEqual([]);
  });
});
