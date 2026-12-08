import type { AuthService, AuthUser } from "./auth";

// Vorschau ohne Netz für Bildschirmfotos und lokale Tests (nur im Build mit VITE_AUTH_PREVIEW=true).
// Es wird keine Mail verschickt und nichts gespeichert. Code „123456“ meldet an.
// Adressen unter „@limit.example“ zeigen die Meldung für das Mail-Limit.

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function previewAuthService(): AuthService {
  let user: AuthUser | null = null;
  const listeners = new Set<(user: AuthUser | null) => void>();
  const emit = () => listeners.forEach((listener) => listener(user));
  return {
    async currentUser() {
      return user;
    },
    onUserChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async sendCode(email) {
      await wait(400);
      if (email.endsWith("@limit.example")) {
        throw { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" };
      }
    },
    async verifyCode(email, code) {
      await wait(400);
      if (code !== "123456") throw { status: 403, code: "otp_expired", message: "Token has expired or is invalid" };
      user = { id: "preview-user", email };
      emit();
    },
    async signOut() {
      user = null;
      emit();
    }
  };
}
