import { useEffect, useReducer } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  authReducer,
  deleteAccountFlow,
  initialAuthState,
  sendCodeFlow,
  signOutFlow,
  verifyCodeFlow,
  type AuthService,
  type AuthState
} from "./auth";
import { supabaseAuthService } from "./authService";
import { previewAuthService, previewListService } from "./authPreview";
import { supabaseListService, type ListService } from "./cloudLists";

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

export type AuthController = {
  state: AuthState;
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

  useEffect(() => {
    if (!service) return;
    let active = true;
    service.currentUser()
      .then((user) => {
        if (active) dispatch({ type: "session", user });
      })
      .catch(() => {
        if (active) dispatch({ type: "session", user: null });
      });
    const unsubscribe = service.onUserChange((user) => dispatch({ type: "session", user }));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [service]);

  if (!service) {
    return {
      state,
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
    sendCode: (email) => sendCodeFlow(service, dispatch, email),
    resendCode: () => sendCodeFlow(service, dispatch, state.email),
    verifyCode: (code) => verifyCodeFlow(service, dispatch, state.email, code),
    changeEmail: () => dispatch({ type: "change-email" }),
    signOut: () => signOutFlow(service, dispatch),
    deleteAccount: () => deleteAccountFlow(service, dispatch)
  };
}
