import { useSyncExternalStore } from "react";

// Startseite: Eine Karte erscheint erst, wenn ihr Bild wirklich geladen ist (Auftrag W-D, Nachtrag).
// Bilder von images.openfoodfacts.org brauchen oft 3–9 s; bis dahin sähe die Karte aus wie „ohne Bild“.
// Kaputte Bilder (Fehler beim Laden) fallen ganz weg. Der Browser hält die Bilder im Cache, die Karte zeigt
// dieselbe Adresse danach sofort.
export type ImageState = "loading" | "loaded" | "failed";

const states = new Map<string, ImageState>();
const listeners = new Set<() => void>();
let version = 0;

function notify() {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Für Tests und Server: ein eigener Lader statt `new Image()`.
export type ImageLoader = (url: string, done: (ok: boolean) => void) => void;

const browserLoader: ImageLoader = (url, done) => {
  const image = new Image();
  image.decoding = "async";
  image.onload = () => done(image.naturalWidth > 0);
  image.onerror = () => done(false);
  image.src = url;
};

let loader: ImageLoader = browserLoader;

export function setImageLoader(next: ImageLoader | null) {
  loader = next ?? browserLoader;
  states.clear();
  queue.length = 0;
  running = 0;
  notify();
}

export function imageState(url: string): ImageState {
  return states.get(url) ?? "loading";
}

// Höchstens so viele Bilder gleichzeitig: Bei langsamer Leitung teilten sich sonst ~50 Bilder die Bandbreite und
// auch die erste Reihe wäre erst am Ende fertig (Messung 14.12.2026).
const MAX_PARALLEL = 4;
const queue: string[] = [];
let running = 0;

function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const url = queue.shift()!;
    running += 1;
    let released = false;
    // Ein hängendes Bild gibt seinen Platz nach 10 s frei; sein Ergebnis zählt trotzdem, wenn es noch kommt.
    const release = () => {
      if (released) return;
      released = true;
      running -= 1;
      pump();
    };
    const timer = typeof window === "undefined" ? undefined : window.setTimeout(release, 10_000);
    loader(url, (ok) => {
      if (timer !== undefined) window.clearTimeout(timer);
      states.set(url, ok ? "loaded" : "failed");
      notify();
      release();
    });
  }
}

// Lädt die Bilder vor (jede Adresse nur einmal) und meldet sich, sobald eines fertig ist.
// first: vor alle wartenden stellen (erste Reihe auf Start), in der gegebenen Reihenfolge.
export function preloadImages(urls: Iterable<string>, { first = false }: { first?: boolean } = {}) {
  const fresh: string[] = [];
  for (const url of urls) {
    if (!url || states.has(url)) {
      // Schon wartend und jetzt dringend: nach vorn holen.
      const waiting = first && url ? queue.indexOf(url) : -1;
      if (waiting >= 0) fresh.push(...queue.splice(waiting, 1));
      continue;
    }
    states.set(url, "loading");
    fresh.push(url);
  }
  if (first) queue.unshift(...fresh);
  else queue.push(...fresh);
  pump();
}

// Neu zeichnen, sobald ein vorgeladenes Bild fertig oder kaputt ist.
export function useImageStates(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

// Nur Einträge mit geladenem Bild, höchstens `limit`. Die Reihe wächst nur am Ende: Sie stoppt beim ersten Bild,
// das noch lädt, damit keine Karte später vor schon sichtbaren eingefügt wird (Layout-Verschiebung, CLS).
export function withLoadedImage<T>(items: T[], urlOf: (item: T) => string | undefined, limit: number) {
  const shown: T[] = [];
  for (const item of items) {
    if (shown.length >= limit) break;
    const url = urlOf(item);
    if (!url) continue;
    const state = imageState(url);
    if (state === "loading") break;
    if (state === "loaded") shown.push(item);
  }
  return shown;
}

// Ist noch ein Bild offen (wird geladen oder noch gar nicht angefordert)? Dann wartet die Reihe noch;
// sind alle kaputt, bleibt sie weg.
export function hasPendingImage<T>(items: readonly T[], urlOf: (item: T) => string | undefined) {
  return items.some((item) => {
    const url = urlOf(item);
    return Boolean(url) && imageState(url!) !== "failed";
  });
}
