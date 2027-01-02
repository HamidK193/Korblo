import { Fredoka_600SemiBold } from '@expo-google-fonts/fredoka/600SemiBold';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka/700Bold';
import { isLoaded, loadAsync } from 'expo-font';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// Fredoka (SIL OFL 1.1) liegt als Datei im App-Bundle und wird lokal registriert, nicht von
// Google geladen. Bis sie bereit ist (oder falls das Laden scheitert), bleibt die Systemschrift.
// Eigener kleiner Speicher statt useFonts im Root-Layout: jede Überschrift rendert neu,
// sobald die Schrift da ist, und nichts wartet auf sie. Das Laden beginnt schon beim Import,
// damit die Schrift meist bereit ist, wenn die Startanimation endet.
const FONTS = { Fredoka_600SemiBold, Fredoka_700Bold };

let ready = Object.keys(FONTS).every((name) => isLoaded(name));
let started = false;
const listeners = new Set<() => void>();

function start() {
  if (ready || started) return;
  started = true;
  loadAsync(FONTS)
    .then(() => {
      ready = true;
      listeners.forEach((listener) => listener());
    })
    .catch(() => {
      // Systemschrift bleibt; kein Fehler für Nutzer.
    });
}

// Die statische Web-Vorschau lädt die Schriften nach dem Mount im Browser.
if (Platform.OS !== 'web' || typeof window !== 'undefined') start();

// Für die Startanimation: wartet, bis Fredoka bereit ist, höchstens `timeoutMs` (scheitert nie).
export function whenDisplayFontReady(timeoutMs: number): Promise<void> {
  if (ready) return Promise.resolve();
  start();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      listeners.delete(done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    listeners.add(done);
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => ready;

export function useDisplayFontReady(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
