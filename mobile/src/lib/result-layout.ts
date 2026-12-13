import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Ansicht der Listen-Seiten (Suche, Angebote, Kategorie, Markt): Kacheln oder Liste. Eine Wahl für alle,
// gespeichert auf dem Gerät unter demselben Schlüssel und mit denselben Werten wie auf der Website
// (web/src/recent.ts). Eigener kleiner Speicher statt AppState, damit ein Wechsel nur die Listen neu zeichnet.
export type ResultLayout = 'grid' | 'list';
export const RESULT_LAYOUT_KEY = 'korblo-view-v1';
export const DEFAULT_RESULT_LAYOUT: ResultLayout = 'grid';

let current: ResultLayout = DEFAULT_RESULT_LAYOUT;
let ready: Promise<void> | undefined;
// Eine Wahl in dieser Sitzung geht vor dem gespeicherten Wert, auch wenn das Lesen später fertig wird.
let chosen = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

// Liest den gespeicherten Wert einmal; Unbekanntes zählt als Standard (Kacheln).
export function loadResultLayout(): Promise<void> {
  if (!ready) {
    ready = AsyncStorage.getItem(RESULT_LAYOUT_KEY).then((raw) => {
      if (chosen || raw !== 'list') return;
      current = 'list';
      emit();
    }, () => undefined);
  }
  return ready;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadResultLayout();
  return () => {
    listeners.delete(listener);
  };
}

export function getResultLayout(): ResultLayout {
  return current;
}

export function setResultLayout(value: ResultLayout) {
  chosen = true;
  if (value === current) return;
  current = value;
  emit();
  void AsyncStorage.setItem(RESULT_LAYOUT_KEY, value).catch(() => undefined);
}

export function useResultLayout(): [ResultLayout, (value: ResultLayout) => void] {
  const layout = useSyncExternalStore(subscribe, getResultLayout, () => DEFAULT_RESULT_LAYOUT);
  return [layout, setResultLayout];
}
