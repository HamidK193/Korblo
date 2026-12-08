import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { AuthService, AuthUser } from "./auth";

function userOf(session: Session | null): AuthUser | null {
  return session ? { id: session.user.id, email: session.user.email ?? null } : null;
}

// Supabase-Anmeldung wie in der App (mobile/src/state/family-state.tsx): signInWithOtp, dann verifyOtp.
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
