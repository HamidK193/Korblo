import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// „Oft gekauft“ auf Start (docs/UX_V3_EINFACH.md, Regel 6): zählt nur auf diesem Gerät, wie oft ein Artikel in den
// Korb gelegt oder abgehakt wurde. Kein Profil auf dem Server, kein Tracking, kein KI-Modell. Eigener kleiner Speicher
// wie „Zuletzt angesehen“ (lib/recent-products.ts); „Alle Daten löschen“ entfernt den Schlüssel.
export const OFTEN_BOUGHT_KEY = 'korblo-often-bought-v1';
// Mehr Artikel braucht keine Reihe; der älteste Eintrag mit der kleinsten Zahl fällt zuerst heraus.
const MAX_ENTRIES = 200;

// n zählt beide Signale. Ältere Zähler bleiben lesbar, bestätigte Haken sind separat erkennbar.
type Count = { n: number; at: number; checked?: number };
export type OftenCounts = Readonly<Record<string, Count>>;

function compareCounts(a: Count, b: Count): number {
  return b.n - a.n || (b.checked ?? 0) - (a.checked ?? 0) || b.at - a.at;
}

const EMPTY: OftenCounts = {};
let current: OftenCounts = EMPTY;
let ready: Promise<void> | undefined;
let generation = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function parse(raw: string | null): OftenCounts {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return EMPTY;
    return Object.fromEntries(Object.entries(value).filter(([, entry]) =>
      typeof entry?.n === 'number' && entry.n > 0 && typeof entry?.at === 'number'));
  } catch {
    return EMPTY;
  }
}

// Gespeicherte und neue Zählungen zusammen; höchstens MAX_ENTRIES.
function merge(stored: OftenCounts, fresh: OftenCounts): OftenCounts {
  const all: Record<string, Count> = { ...stored };
  for (const [id, entry] of Object.entries(fresh)) {
    const before = all[id];
    const checked = (before?.checked ?? 0) + (entry.checked ?? 0);
    all[id] = before ? {
      n: before.n + entry.n,
      at: Math.max(before.at, entry.at),
      ...(checked ? { checked } : {}),
    } : entry;
  }
  const kept = Object.entries(all).sort(([, a], [, b]) => compareCounts(a, b)).slice(0, MAX_ENTRIES);
  return Object.fromEntries(kept);
}

function load(): Promise<void> {
  if (!ready) {
    const started = generation;
    ready = AsyncStorage.getItem(OFTEN_BOUGHT_KEY).then((raw) => {
      const stored = parse(raw);
      if (started !== generation || !Object.keys(stored).length) return;
      current = merge(stored, current);
      emit();
    }, () => undefined);
  }
  return ready;
}

function save() {
  void load().then(() => AsyncStorage.setItem(OFTEN_BOUGHT_KEY, JSON.stringify(current))).catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => {
    listeners.delete(listener);
  };
}

// Ein Artikel kam in den Korb oder wurde abgehakt.
export function noteBought(productId: string, now = Date.now(), checked = false) {
  current = merge(current, { [productId]: { n: 1, at: now, ...(checked ? { checked: 1 } : {}) } });
  emit();
  save();
}

export function clearOftenBought() {
  generation += 1;
  ready = Promise.resolve();
  current = EMPTY;
  emit();
  void AsyncStorage.removeItem(OFTEN_BOUGHT_KEY).catch(() => undefined);
}

export function useOftenBought(): OftenCounts {
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}

// Artikel nach Häufigkeit, bei Gleichstand der zuletzt gekaufte zuerst.
export function rankedOftenBought(counts: OftenCounts): string[] {
  return Object.entries(counts).sort(([, a], [, b]) => compareCounts(a, b)).map(([id]) => id);
}
