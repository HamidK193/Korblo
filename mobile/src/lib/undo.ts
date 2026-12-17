import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// „Rückgängig“ nach dem Löschen (Regel für alle Plattformen, 13.12.2026): Der Eintrag verschwindet sofort, die
// App zeigt 5 Sekunden „Rückgängig“. `commit` (z. B. Löschen auf dem Server) läuft erst danach; ein neues
// Angebot oder das Verlassen der App schreibt das vorige sofort fest. Gleiche Regel wie web/src/delayedDelete.ts.
// „Korb leeren“ hat seine eigene Leiste über dem Inhalt (warenkorb.tsx); diese hier gilt für alles andere, auch für
// einen einzelnen entfernten Artikel im Korb.
export const UNDO_MS = 5_000;

export type UndoOffer = { text: string; undo: () => void; commit?: () => unknown };
type Entry = UndoOffer & { id: number };

let current: Entry | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let sequence = 0;
const listeners = new Set<() => void>();

function take(): Entry | undefined {
  const entry = current;
  if (timer) clearTimeout(timer);
  timer = undefined;
  current = undefined;
  if (entry) listeners.forEach((listener) => listener());
  return entry;
}

export function offerUndo(offer: UndoOffer): void {
  commitUndo();
  current = { ...offer, id: ++sequence };
  timer = setTimeout(commitUndo, UNDO_MS);
  listeners.forEach((listener) => listener());
  AccessibilityInfo.announceForAccessibility(`${offer.text}. Rückgängig ist kurz möglich.`);
}

// Schreibt das offene Angebot fest (nach Ablauf, beim nächsten Löschen oder wenn die App in den Hintergrund geht).
export function commitUndo(): void {
  const entry = take();
  if (entry?.commit) void Promise.resolve().then(entry.commit).catch(() => undefined);
}

export function undoNow(): void {
  take()?.undo();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUndoOffer(): Entry | undefined {
  return useSyncExternalStore(subscribe, () => current);
}
