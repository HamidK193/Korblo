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
  notify();
}

export function imageState(url: string): ImageState {
  return states.get(url) ?? "loading";
}

// Lädt die Bilder vor (jede Adresse nur einmal) und meldet sich, sobald eines fertig ist.
export function preloadImages(urls: Iterable<string>) {
  for (const url of urls) {
    if (!url || states.has(url)) continue;
    states.set(url, "loading");
    loader(url, (ok) => {
      states.set(url, ok ? "loaded" : "failed");
      notify();
    });
  }
}

// Neu zeichnen, sobald ein vorgeladenes Bild fertig oder kaputt ist.
export function useImageStates(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

// Nur Einträge mit geladenem Bild, höchstens `limit`.
export function withLoadedImage<T>(items: T[], urlOf: (item: T) => string | undefined, limit: number) {
  return items.filter((item) => {
    const url = urlOf(item);
    return Boolean(url) && imageState(url!) === "loaded";
  }).slice(0, limit);
}
