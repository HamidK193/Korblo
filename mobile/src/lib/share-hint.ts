import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Einmalige Hinweis-Karte „Zusammen einkaufen?“ im Korb (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen
// sichtbar machen“ Punkt 3). „Schließen“ oder eine erfolgreiche Einladung blenden sie dauerhaft aus, nur
// auf diesem Gerät. „Alle Daten löschen“ entfernt den Schlüssel.
export const SHARE_HINT_KEY = 'korblo-share-hint-v1';
export const SHARE_HINT_MIN_ITEMS = 3;

// undefined, solange der gespeicherte Stand noch nicht gelesen ist: dann keine Karte, damit sie nicht aufblitzt.
let dismissed: boolean | undefined;
let ready: Promise<void> | undefined;
// Steigt bei clearShareHint: ein Lesen, das davor begonnen hat, ändert nichts mehr.
let generation = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function load(): Promise<void> {
  if (!ready) {
    const started = generation;
    ready = AsyncStorage.getItem(SHARE_HINT_KEY).then((raw) => {
      if (started !== generation || dismissed) return;
      dismissed = raw === '1';
      emit();
    }, () => {
      if (started !== generation || dismissed !== undefined) return;
      dismissed = false;
      emit();
    });
  }
  return ready;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => {
    listeners.delete(listener);
  };
}

export function dismissShareHint() {
  if (dismissed) return;
  dismissed = true;
  emit();
  void AsyncStorage.setItem(SHARE_HINT_KEY, '1').catch(() => undefined);
}

export function clearShareHint() {
  generation += 1;
  ready = Promise.resolve();
  dismissed = false;
  emit();
  void AsyncStorage.removeItem(SHARE_HINT_KEY).catch(() => undefined);
}

export function useShareHintDismissed(): boolean | undefined {
  return useSyncExternalStore(subscribe, () => dismissed, () => undefined);
}

// Die Karte erscheint ab 3 Artikeln, solange der Korb mit niemandem geteilt ist und sie nicht geschlossen
// wurde. Sie ist die eine Hinweis-Karte der Seite: Steht schon ein anderer Hinweis da, wartet sie.
export function showShareHint({ itemCount, shared, dismissed: closed, otherHint }: {
  itemCount: number; shared: boolean; dismissed: boolean | undefined; otherHint: boolean;
}): boolean {
  return closed === false && !shared && !otherHint && itemCount >= SHARE_HINT_MIN_ITEMS;
}
