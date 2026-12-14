import { useEffect, useReducer, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  authReducer,
  deleteAccountFlow,
  initialAuthState,
  providerSignInFlow,
  restoreSessionFlow,
  sendCodeFlow,
  visibleProviders,
  signOutFlow,
  verifyCodeFlow,
  type AuthService,
  type AuthState,
  type OAuthProvider
} from "./auth";
import { supabaseAuthService } from "./authService";
import { previewAuthService, previewListService } from "./authPreview";
import { supabaseListService, type ListService } from "./cloudLists";
import { lazyService, supabaseConfigured } from "./supabaseClient";

// Vorschau nur mit VITE_AUTH_PREVIEW=true beim Bauen (keine Mails, keine Daten), sonst Supabase.
// Ohne Supabase-Konfiguration ist die Anmeldung nicht verfügbar.
export function createAuthService(client: SupabaseClient | null): AuthService | null {
  if (import.meta.env.VITE_AUTH_PREVIEW === "true") return previewAuthService();
  return client ? supabaseAuthService(client) : null;
}

export const authPreviewMode = import.meta.env.VITE_AUTH_PREVIEW === "true";

// Listen im Konto über dieselbe Verbindung (Vorschau: im Speicher).
export function createListService(client: SupabaseClient | null): ListService | null {
  if (import.meta.env.VITE_AUTH_PREVIEW === "true") return previewListService(client);
  return client ? supabaseListService(client) : null;
}

// Wie oben, aber der Supabase-Client wird erst beim ersten Aufruf nachgeladen (supabaseClient.ts).
export function lazyAuthService(): AuthService | null {
  if (authPreviewMode) return previewAuthService();
  if (!supabaseConfigured) return null;
  return lazyService((client) => supabaseAuthService(client!), ["onUserChange"], ["onUserChange", "currentUser", "completeRedirect", "providers"]);
}

export function lazyListService(): ListService | null {
  if (authPreviewMode) return lazyService((client) => previewListService(client), ["subscribe", "subscribeLists"]);
  if (!supabaseConfigured) return null;
  return lazyService((client) => supabaseListService(client!), ["subscribe", "subscribeLists"]);
}

export type AuthController = {
  state: AuthState;
  // Anbieter, die als Knopf erscheinen (eingeschaltet und im Browser nutzbar).
  providers: OAuthProvider[];
  signInWith: (provider: OAuthProvider) => Promise<boolean>;
  sendCode: (email: string) => Promise<boolean>;
  resendCode: () => Promise<boolean>;
  verifyCode: (code: string) => Promise<boolean>;
  changeEmail: () => void;
  signOut: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
};

const unavailable = async () => false;

export function useAuth(service: AuthService | null): AuthController {
  const [state, dispatch] = useReducer(authReducer, service !== null, initialAuthState);
  const [enabled, setEnabled] = useState<OAuthProvider[]>([]);

  useEffect(() => {
    if (!service) return;
    let active = true;
    // Rückkehr von Google/Apple zuerst abschließen, dann die Sitzung übernehmen.
    void restoreSessionFlow(service, (action) => {
      if (active) dispatch(action);
    });
    service.providers()
      .then((list) => {
        if (active) setEnabled(list);
      })
      .catch(() => undefined);
    const unsubscribe = service.onUserChange((user) => dispatch({ type: "session", user }));
    // Zurück vom Anbieter ohne Anmeldung (Seite aus dem Verlaufs-Cache): Knöpfe wieder freigeben.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void service.currentUser().then((user) => dispatch({ type: "session", user })).catch(() => undefined);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [service]);

  if (!service) {
    return {
      state,
      providers: [],
      signInWith: unavailable,
      sendCode: unavailable,
      resendCode: unavailable,
      verifyCode: unavailable,
      changeEmail: () => undefined,
      signOut: unavailable,
      deleteAccount: unavailable
    };
  }
  return {
    state,
    // In der Vorschau alle Knöpfe zeigen, damit sich die Gestaltung prüfen lässt.
    providers: visibleProviders(enabled, authPreviewMode),
    signInWith: (provider) => providerSignInFlow(service, dispatch, provider),
    sendCode: (email) => sendCodeFlow(service, dispatch, email),
    resendCode: () => sendCodeFlow(service, dispatch, state.email),
    verifyCode: (code) => verifyCodeFlow(service, dispatch, state.email, code),
    changeEmail: () => dispatch({ type: "change-email" }),
    signOut: () => signOutFlow(service, dispatch),
    deleteAccount: () => deleteAccountFlow(service, dispatch)
  };
}
