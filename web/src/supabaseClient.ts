import type { SupabaseClient } from "@supabase/supabase-js";

// Der volle Supabase-Client (Anmeldung, Realtime, Speicher; etwa 55 KB gzip) gehört nicht ins Start-Paket
// (Messung 14.12.2026: LCP 17 s bei langsamem 4G). Öffentliche Abfragen laufen über `supabase` aus
// supabase.ts (nur PostgREST); dieser Client wird erst nachgeladen, wenn Anmeldung, Korb im Konto, Meldungen
// oder Plus ihn brauchen – frühestens, wenn der Browser nach dem Start Luft hat.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

let pending: Promise<SupabaseClient | null> | null = null;

// Nach dem Laden der Seite und einer ruhigen Phase, spätestens nach 8 s: Der Client soll nicht mit den
// Preisdaten um die Leitung konkurrieren. Braucht ihn jemand früher (Anmelden), geht es sofort los.
let startNow: (() => void) | null = null;
function afterStart() {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined") return resolve();
    startNow = resolve;
    window.setTimeout(resolve, 8_000);
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    // Erst 3 s nach dem Laden: Start-Antwort und erste Bilder gehen vor.
    const later = () => window.setTimeout(() => (idle ? idle(() => resolve(), { timeout: 2_000 }) : resolve()), 3_000);
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
  });
}

// Bei einer Handlung der Person (Anmelden, Melden …) nicht auf die ruhige Phase warten.
export function loadSupabaseClientNow() {
  const client = loadSupabaseClient();
  startNow?.();
  return client;
}

export function loadSupabaseClient(): Promise<SupabaseClient | null> {
  if (!url || !key) return Promise.resolve(null);
  pending ??= afterStart()
    .then(() => import("@supabase/supabase-js"))
    .then(({ createClient }) => createClient(url, key, {
      // Anmeldung per E-Mail-Code, Google oder Apple (siehe auth.ts); die Sitzung liegt im Local Storage.
      // PKCE: Google/Apple leiten mit ?code= zurück; den Tausch übernimmt authService.completeRedirect.
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" }
    }));
  return pending;
}

// Dienst, der den Client erst beim ersten Aufruf lädt. Methoden mit Abmelde-Rückgabe (onUserChange, subscribe …)
// geben sofort eine Abmeldefunktion zurück und melden sich an, sobald der Dienst da ist. Methoden in `background`
// (Sitzung beim Start prüfen) warten auf die ruhige Phase, alle anderen sind Handlungen und laden sofort.
export function lazyService<T extends object>(
  create: (client: SupabaseClient | null) => T,
  listeners: readonly (keyof T)[],
  background: readonly (keyof T)[] = listeners
): T {
  let service: Promise<T> | null = null;
  const get = (name?: keyof T) => {
    if (name === undefined || !background.includes(name)) startNow?.();
    return (service ??= loadSupabaseClient().then(create));
  };
  return new Proxy({} as T, {
    get(_target, name) {
      if (listeners.includes(name as keyof T)) {
        return (...args: unknown[]) => {
          let stop: (() => void) | null = null;
          let cancelled = false;
          void get(name as keyof T).then((real) => {
            if (cancelled) return;
            stop = (real[name as keyof T] as (...inner: unknown[]) => () => void)(...args);
          }, () => undefined);
          return () => {
            cancelled = true;
            stop?.();
          };
        };
      }
      return (...args: unknown[]) => get(name as keyof T).then((real) => (real[name as keyof T] as (...inner: unknown[]) => unknown)(...args));
    }
  });
}
