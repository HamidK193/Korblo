import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { AuthService, AuthUser, OAuthProvider } from "./auth";
import { OAUTH_PROVIDERS } from "./auth";

function userOf(session: Session | null): AuthUser | null {
  return session ? { id: session.user.id, email: session.user.email ?? null } : null;
}

// Rücksprung nach Google/Apple: dieselbe Seite ohne Parameter und ohne #-Teil
// (Supabase hängt ?code= an; erlaubt sind https://korblo.de/** in supabase/auth-config.json).
function redirectTarget() {
  return `${window.location.origin}${window.location.pathname}`;
}

// Anmelde-Parameter aus der Adresse entfernen und zum Profil springen.
function cleanUpUrl() {
  const url = new URL(window.location.href);
  for (const key of ["code", "error", "error_code", "error_description", "state"]) url.searchParams.delete(key);
  url.hash = "profil";
  window.history.replaceState(window.history.state, "", url);
}

// Supabase-Anmeldung wie in der App (mobile/src/state/family-state.tsx, mobile/src/lib/social-auth.ts):
// E-Mail-Code (signInWithOtp, verifyOtp) oder Google/Apple (signInWithOAuth mit PKCE).
// Die Sitzung hält supabase-js im Local Storage des Browsers; Tokens werden hier nie ausgegeben.
export function supabaseAuthService(client: SupabaseClient): AuthService {
  return {
    async currentUser() {
      const { data } = await client.auth.getSession();
      return userOf(data.session);
    },
    onUserChange(listener) {
      // Im Rückruf keine weiteren Supabase-Aufrufe (sonst blockiert die Sitzungssperre).
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(userOf(session)));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw error;
    },
    async verifyCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
      if (error) throw error;
    },
    async providers() {
      // Öffentliche Auth-Einstellungen; so erscheint ein Knopf erst, wenn der Anbieter eingeschaltet ist.
      const env = import.meta.env;
      const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY } });
      if (!response.ok) throw new Error(`auth settings ${response.status}`);
      const { external } = (await response.json()) as { external?: Record<string, boolean> };
      return OAUTH_PROVIDERS.filter((provider) => external?.[provider]);
    },
    async signInWithProvider(provider: OAuthProvider) {
      const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTarget() } });
      if (error) throw error;
    },
    async completeRedirect() {
      const params = new URLSearchParams(window.location.search);
      const failure = params.get("error_description") ?? params.get("error");
      const code = params.get("code");
      if (!failure && !code) return false;
      cleanUpUrl();
      if (failure) throw { code: params.get("error_code") ?? params.get("error") ?? undefined, message: failure };
      const { error } = await client.auth.exchangeCodeForSession(code!);
      if (error) throw error;
      return true;
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
    },
    async deleteAccount() {
      // Serverfunktion wie in der App: löscht Konto, eigene Listen und Mitgliedschaften.
      const { error } = await client.rpc("delete_my_account");
      if (error) throw error;
      // Die Sitzung gibt es danach nicht mehr; lokal abmelden, Fehler dabei sind egal.
      await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    }
  };
}
