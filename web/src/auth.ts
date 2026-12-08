// Anmeldung wie in der App: mit Google, Apple oder per E-Mail-Code (Supabase Auth). Keine Passwörter.
// Ein neues Konto entsteht bei der ersten Anmeldung, „Anmelden“ und „Registrieren“ sind derselbe Weg.
// Dieses Modul ist rein (ohne React und ohne Netz), damit sich die Zustände testen lassen.

export const OTP_LENGTH = 6;
// Supabase erlaubt einen neuen Code pro Adresse frühestens nach 60 Sekunden.
export const RESEND_COOLDOWN_SECONDS = 60;

export type AuthUser = { id: string; email: string | null };

// Anmeldung über Dritte (OAuth über Supabase): Die Seite springt zum Anbieter und kommt mit ?code= zurück.
export type OAuthProvider = "google" | "apple";
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ["apple", "google"];
export const PROVIDER_NAMES: Record<OAuthProvider, string> = { google: "Google", apple: "Apple" };
// Apple im Browser braucht in Supabase die Apple-Services-ID mit Schlüssel (Apple-Developer-Konto).
// Erst danach auf true setzen; vorher bliebe ein Knopf stehen, der nicht funktioniert.
export const APPLE_BROWSER_LOGIN_READY = false;

export type AuthPhase = "unavailable" | "loading" | "signed-out" | "code-sent" | "signed-in";
export type AuthTask = "send" | "verify" | "oauth" | "sign-out" | "delete";

export type AuthState = {
  phase: AuthPhase;
  user: AuthUser | null;
  // Adresse, an die der Code ging; nur im Speicher der Seite, nie im Browser-Speicher.
  email: string;
  pending: AuthTask | null;
  error: string | null;
  // Ab diesem Zeitpunkt (ms) darf ein neuer Code angefordert werden …
  resendAvailableAt: number;
  // … und zwar für diese Adresse (klein geschrieben) oder „*“ für alle (allgemeines Mail-Limit).
  cooldownFor: string;
};

export type AuthAction =
  | { type: "session"; user: AuthUser | null }
  | { type: "start"; task: AuthTask }
  | { type: "code-sent"; email: string; now: number }
  | { type: "failure"; error: string; retryAfterSeconds?: number; now?: number; cooldownFor?: string }
  | { type: "change-email" }
  | { type: "signed-out" };

export function initialAuthState(available: boolean): AuthState {
  return {
    phase: available ? "loading" : "unavailable",
    user: null,
    email: "",
    pending: null,
    error: null,
    resendAvailableAt: 0,
    cooldownFor: ""
  };
}

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  if (state.phase === "unavailable") return state;
  switch (action.type) {
    case "session":
      if (action.user) {
        return { ...state, phase: "signed-in", user: action.user, email: "", pending: null, error: null };
      }
      // Während auf den Code gewartet wird, ändert „keine Sitzung“ nichts.
      if (state.phase === "code-sent") return state;
      return { ...state, phase: "signed-out", user: null, pending: null };
    case "start":
      return { ...state, pending: action.task, error: null };
    case "code-sent":
      return {
        ...state,
        phase: "code-sent",
        email: action.email,
        pending: null,
        error: null,
        resendAvailableAt: action.now + RESEND_COOLDOWN_SECONDS * 1000,
        cooldownFor: action.email.toLowerCase()
      };
    case "failure": {
      if (!action.retryAfterSeconds || action.now === undefined) return { ...state, pending: null, error: action.error };
      const cooldownFor = action.cooldownFor ?? "*";
      const until = action.now + action.retryAfterSeconds * 1000;
      return {
        ...state,
        pending: null,
        error: action.error,
        cooldownFor,
        resendAvailableAt: cooldownFor === state.cooldownFor ? Math.max(state.resendAvailableAt, until) : until
      };
    }
    case "change-email":
      return { ...state, phase: "signed-out", pending: null, error: null };
    case "signed-out":
      return { ...state, phase: "signed-out", user: null, email: "", pending: null, error: null };
  }
}

export function isValidEmail(value: string) {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email);
}

// Nur Ziffern, höchstens so viele wie der Code hat (auch beim Einfügen aus der Mail).
export function normalizeOtp(value: string) {
  return value.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

// Wartezeit bis zum nächsten Code für diese Adresse (0 = sofort möglich).
export function secondsUntilResend(state: Pick<AuthState, "resendAvailableAt" | "cooldownFor">, now: number, email: string) {
  if (!state.cooldownFor) return 0;
  if (state.cooldownFor !== "*" && state.cooldownFor !== email.trim().toLowerCase()) return 0;
  return Math.max(0, Math.ceil((state.resendAvailableAt - now) / 1000));
}

type ErrorLike = { status?: number; code?: string; message?: string; name?: string };

function asErrorLike(error: unknown): ErrorLike {
  if (error && typeof error === "object") return error as ErrorLike;
  return { message: String(error ?? "") };
}

const DEFAULT_ERRORS: Record<AuthTask, string> = {
  send: "Die E-Mail konnte nicht gesendet werden. Prüfe die Adresse oder versuch es später noch einmal.",
  verify: "Die Anmeldung hat nicht geklappt. Versuch es noch einmal.",
  oauth: "Die Anmeldung hat nicht geklappt. Versuch es noch einmal oder melde dich per E-Mail-Code an.",
  "sign-out": "Abmelden hat nicht geklappt. Prüfe deine Verbindung und versuch es noch einmal.",
  delete: "Das Konto konnte nicht gelöscht werden. Versuch es später noch einmal oder schreib an support@korblo.de."
};

// Server-Fehler in verständliche Sätze übersetzen; nie Tokens oder Rohdaten anzeigen.
export function authErrorMessage(error: unknown, task: AuthTask): { text: string; retryAfterSeconds?: number; cooldown?: "address" | "all" } {
  const { status, code, message = "", name } = asErrorLike(error);
  const lower = message.toLowerCase();

  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429 || lower.includes("rate limit")) {
    const wait = /after (\d+) seconds?/i.exec(message);
    if (wait) {
      const seconds = Number(wait[1]);
      return { text: `Bitte warte noch ${seconds} Sekunden, bevor du einen neuen Code anforderst.`, retryAfterSeconds: seconds, cooldown: "address" };
    }
    return {
      text: "Gerade werden sehr viele Anmeldecodes verschickt. Bitte versuch es später noch einmal, spätestens in einer Stunde klappt es wieder.",
      retryAfterSeconds: RESEND_COOLDOWN_SECONDS,
      cooldown: "all"
    };
  }
  if (name === "AuthRetryableFetchError" || /failed to fetch|networkerror|network request failed|load failed/.test(lower)) {
    return { text: "Keine Verbindung zum Server. Prüfe deine Internetverbindung und versuch es noch einmal." };
  }
  if (task === "oauth" && (code === "access_denied" || lower.includes("access_denied") || lower.includes("cancel"))) {
    return { text: "Die Anmeldung wurde abgebrochen. Du kannst es noch einmal versuchen oder einen anderen Weg wählen." };
  }
  if (task === "oauth" && (code === "provider_disabled" || lower.includes("provider is not enabled"))) {
    return { text: "Diese Anmeldeart ist gerade nicht verfügbar. Bitte wähle einen anderen Weg." };
  }
  if (task === "verify" && (code === "otp_expired" || status === 401 || status === 403 || lower.includes("expired") || lower.includes("invalid"))) {
    return { text: "Der Code stimmt nicht oder ist abgelaufen. Prüfe die Ziffern oder fordere einen neuen Code an." };
  }
  if (task === "send" && (code === "email_address_invalid" || code === "validation_failed" || code === "email_address_not_authorized")) {
    return { text: "Mit dieser E-Mail-Adresse klappt die Anmeldung nicht. Prüfe die Schreibweise." };
  }
  if (code === "signup_disabled" || code === "otp_disabled" || code === "email_provider_disabled") {
    return { text: "Die Anmeldung ist gerade nicht möglich. Bitte versuch es später noch einmal." };
  }
  return { text: DEFAULT_ERRORS[task] };
}

// Schnittstelle zum Anmeldedienst; in der Website Supabase, in Tests und in der Vorschau ein Ersatz ohne Netz.
export type AuthService = {
  currentUser(): Promise<AuthUser | null>;
  onUserChange(listener: (user: AuthUser | null) => void): () => void;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  // Eingeschaltete Anbieter (öffentliche Auth-Einstellungen von Supabase).
  providers(): Promise<OAuthProvider[]>;
  // Leitet zum Anbieter weiter; die Seite wird dabei verlassen.
  signInWithProvider(provider: OAuthProvider): Promise<void>;
  // Nach der Rückkehr vom Anbieter: Code aus der Adresse gegen eine Sitzung tauschen und die Adresse aufräumen.
  // false, wenn die Adresse keinen Anmelde-Code enthält.
  completeRedirect(): Promise<boolean>;
  // Nur dieses Gerät abmelden; die App auf dem Handy bleibt angemeldet.
  signOut(): Promise<void>;
  // Konto mit allen Listen und Mitgliedschaften endgültig löschen (wie in der App), danach abmelden.
  deleteAccount(): Promise<void>;
};

type Dispatch = (action: AuthAction) => void;

// Abläufe ohne React, damit Tests sie mit einem Ersatzdienst prüfen können.
export async function sendCodeFlow(service: AuthService, dispatch: Dispatch, email: string, now: () => number = Date.now) {
  const address = email.trim();
  if (!isValidEmail(address)) {
    dispatch({ type: "failure", error: "Bitte gib eine gültige E-Mail-Adresse ein." });
    return false;
  }
  dispatch({ type: "start", task: "send" });
  try {
    await service.sendCode(address);
    dispatch({ type: "code-sent", email: address, now: now() });
    return true;
  } catch (error) {
    const { text, retryAfterSeconds, cooldown } = authErrorMessage(error, "send");
    dispatch({
      type: "failure",
      error: text,
      retryAfterSeconds,
      now: now(),
      cooldownFor: cooldown === "address" ? address.toLowerCase() : "*"
    });
    return false;
  }
}

export async function verifyCodeFlow(service: AuthService, dispatch: Dispatch, email: string, code: string) {
  const token = normalizeOtp(code);
  if (token.length !== OTP_LENGTH) {
    dispatch({ type: "failure", error: `Der Code hat ${OTP_LENGTH} Ziffern.` });
    return false;
  }
  dispatch({ type: "start", task: "verify" });
  try {
    await service.verifyCode(email, token);
    // Der Dienst meldet die Sitzung auch über onUserChange; hier sofort den Stand nach der Prüfung übernehmen.
    const user = await service.currentUser();
    if (!user) throw new Error("no session after verification");
    dispatch({ type: "session", user });
    return true;
  } catch (error) {
    dispatch({ type: "failure", error: authErrorMessage(error, "verify").text });
    return false;
  }
}

export async function providerSignInFlow(service: AuthService, dispatch: Dispatch, provider: OAuthProvider) {
  dispatch({ type: "start", task: "oauth" });
  try {
    // Im Erfolgsfall verlässt der Browser die Seite; „pending“ bleibt bis dahin stehen.
    await service.signInWithProvider(provider);
    return true;
  } catch (error) {
    dispatch({ type: "failure", error: authErrorMessage(error, "oauth").text });
    return false;
  }
}

// Beim Laden: Rückkehr vom Anbieter abschließen, sonst die bestehende Sitzung übernehmen.
export async function restoreSessionFlow(service: AuthService, dispatch: Dispatch) {
  try {
    await service.completeRedirect();
  } catch (error) {
    dispatch({ type: "session", user: null });
    dispatch({ type: "failure", error: authErrorMessage(error, "oauth").text });
    return;
  }
  try {
    dispatch({ type: "session", user: await service.currentUser() });
  } catch {
    dispatch({ type: "session", user: null });
  }
}

// Anbieter in fester Reihenfolge (Apple zuerst, wie Apple es verlangt); Apple im Browser erst, wenn eingerichtet.
export function visibleProviders(enabled: readonly OAuthProvider[], appleReady = APPLE_BROWSER_LOGIN_READY) {
  return OAUTH_PROVIDERS.filter((provider) => enabled.includes(provider) && (provider !== "apple" || appleReady));
}

export async function signOutFlow(service: AuthService, dispatch: Dispatch) {
  dispatch({ type: "start", task: "sign-out" });
  try {
    await service.signOut();
    dispatch({ type: "signed-out" });
    return true;
  } catch (error) {
    dispatch({ type: "failure", error: authErrorMessage(error, "sign-out").text });
    return false;
  }
}

export async function deleteAccountFlow(service: AuthService, dispatch: Dispatch) {
  dispatch({ type: "start", task: "delete" });
  try {
    await service.deleteAccount();
    dispatch({ type: "signed-out" });
    return true;
  } catch (error) {
    dispatch({ type: "failure", error: authErrorMessage(error, "delete").text });
    return false;
  }
}

// Anfangsbuchstabe für den Avatar oben rechts.
export function accountInitial(user: AuthUser | null) {
  const first = user?.email?.trim().charAt(0);
  return first ? first.toLocaleUpperCase("de-DE") : "K";
}
