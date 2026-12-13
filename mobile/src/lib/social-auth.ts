import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '@/constants/app';
import { supabase } from '@/lib/supabase';

// Anmeldung mit Google oder Apple über Supabase Auth.
// - Google: natives Fenster im eigenen Build, in Expo Go (und als Rückfall) im Browser (OAuth mit PKCE).
// - Apple: auf dem iPhone natives „Mit Apple anmelden“ (auch in Expo Go), sonst im Browser.
//   Der Browser-Weg braucht in Supabase die Apple-Services-ID mit Schlüssel (docs/SUPABASE_SETUP.md).

export type SocialProvider = 'google' | 'apple';
export type SignInResult = 'ok' | 'cancelled';

const nativeGoogleAvailable =
  Platform.OS !== 'web' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  (Platform.OS !== 'ios' || GOOGLE_IOS_CLIENT_ID !== undefined);

// Ziel nach der Browser-Anmeldung (muss in Supabase unter Redirect URLs erlaubt sein: korblo://**).
// Auf dem iPhone fängt das Anmeldefenster (ASWebAuthenticationSession) die Adresse selbst ab, daher
// reicht das App-Schema, auch in Expo Go. Keine Rechner-IP in der Adresse: Cloudflare vor Supabase
// blockiert Anfragen mit Tailscale-IP (exp://100.x.x.x) mit „Sorry, you have been blocked“.
// Android in Expo Go braucht die exp://-Adresse, weil nur Expo Go sie empfängt.
export const authRedirectUrl = Platform.OS === 'ios' ? 'korblo://auth/callback' : Linking.createURL('auth/callback');

// Welche Anbieter in Supabase eingeschaltet sind (öffentliche Auth-Einstellungen, ohne Anmeldung).
// So erscheint ein Knopf erst, wenn der Anbieter wirklich funktioniert.
export async function enabledProviders(): Promise<SocialProvider[]> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!response.ok) throw new Error(`settings ${response.status}`);
    const { external } = (await response.json()) as { external?: Record<string, boolean> };
    return (['apple', 'google'] as const).filter((provider) => external?.[provider]);
  } catch {
    // Ohne Verbindung zeigen wir Google wie bisher; ein Fehler erscheint dann beim Tippen.
    return ['google'];
  }
}

// Natives „Mit Apple anmelden“ gibt es nur auf dem iPhone.
export async function appleNativeAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const AppleAuthentication = await import('expo-apple-authentication');
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

// Fehler mit Code aus dem Google-Fenster (z. B. „10“ = DEVELOPER_ERROR), damit die Meldung ihn nennen kann.
export class GoogleSignInError extends Error {
  constructor(readonly code: string) {
    super(`google sign-in failed (${code})`);
  }
}

// Code aus einem Anmeldefehler, falls es einen gibt (Google-Fenster oder Supabase).
export function signInErrorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' || typeof code === 'number' ? String(code) : undefined;
}

// Nur der Schritt bei Google: liefert das ID-Token, undefined bei Abbruch, sonst GoogleSignInError.
async function googleIdToken(): Promise<string | undefined> {
  // Erst hier laden, damit Expo Go ohne das native Modul startet (require statt import(), das kann jest nicht).
  const { GoogleSignin, isSuccessResponse, statusCodes } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  try {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return undefined;
    if (!response.data.idToken) throw new GoogleSignInError('no-id-token');
    return response.data.idToken;
  } catch (error) {
    const code = signInErrorCode(error) ?? 'unknown';
    if (code === statusCodes.SIGN_IN_CANCELLED) return undefined;
    throw error instanceof GoogleSignInError ? error : new GoogleSignInError(code);
  }
}

async function signInGoogleNative(): Promise<SignInResult> {
  let token: string | undefined;
  try {
    token = await googleIdToken();
  } catch (error) {
    // Android im Play-Build (13.12.2026): Ist der Fingerabdruck der App-Signatur bei Google nicht als
    // Android-Client eingetragen, endet das Google-Fenster mit Code 10 (DEVELOPER_ERROR), ohne dass
    // Supabase etwas sieht. Dann im Browser weiter wie auf der Website; der braucht keinen Fingerabdruck.
    if (Platform.OS === 'android' && error instanceof GoogleSignInError) return signInWithBrowser('google');
    throw error;
  }
  if (!token) return 'cancelled';
  const { error } = await supabase!.auth.signInWithIdToken({ provider: 'google', token });
  if (error) throw error;
  return 'ok';
}

async function signInAppleNative(): Promise<SignInResult> {
  const AppleAuthentication = await import('expo-apple-authentication');
  // Apple bekommt den Hash, Supabase den Rohwert und prüft, dass beide zusammengehören.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: Awaited<ReturnType<typeof AppleAuthentication.signInAsync>>;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw error;
  }
  if (!credential.identityToken) throw new Error('no identity token');
  const { error } = await supabase!.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: rawNonce });
  if (error) throw error;
  // Den Namen schickt Apple nur bei der allerersten Anmeldung; als Vorschlag für den Anzeigenamen merken.
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  if (name) await supabase!.auth.updateUser({ data: { full_name: name } }).catch(() => undefined);
  return 'ok';
}

async function signInWithBrowser(provider: SocialProvider): Promise<SignInResult> {
  const { data, error } = await supabase!.auth.signInWithOAuth({
    provider,
    options: { redirectTo: authRedirectUrl, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, authRedirectUrl);
  if (result.type !== 'success') return 'cancelled';
  await completeAuthFromUrl(result.url);
  return 'ok';
}

// Übernimmt den Anmelde-Code aus der Rückleitungs-Adresse.
export async function completeAuthFromUrl(url: string): Promise<void> {
  const { queryParams } = Linking.parse(url);
  const errorText = queryParams?.error_description ?? queryParams?.error;
  if (errorText) throw new Error(String(errorText));
  const code = queryParams?.code;
  if (typeof code !== 'string') throw new Error('no auth code');
  const { error } = await supabase!.auth.exchangeCodeForSession(code);
  if (error) throw error;
}

// Meldet mit dem Google-Konto an; 'cancelled', wenn der Nutzer abbricht.
export async function signInWithGoogle(): Promise<SignInResult> {
  if (!supabase) throw new Error('not configured');
  return nativeGoogleAvailable ? signInGoogleNative() : signInWithBrowser('google');
}

// Meldet mit der Apple-ID an; 'cancelled', wenn der Nutzer abbricht.
export async function signInWithApple(): Promise<SignInResult> {
  if (!supabase) throw new Error('not configured');
  return (await appleNativeAvailable()) ? signInAppleNative() : signInWithBrowser('apple');
}
