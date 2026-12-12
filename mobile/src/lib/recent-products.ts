import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { Product } from '@/data/products';

// „Zuletzt angesehen“ auf der Startseite: die zuletzt geöffneten Produkte, nur auf diesem Gerät
// (wie iPhone und Website, docs/APP_ABGLEICH.md). Eigener kleiner Speicher statt AppState, damit ein
// neuer Eintrag nicht die ganze App neu zeichnet. „Alle Daten löschen“ entfernt den Schlüssel.
export const RECENT_PRODUCTS_KEY = 'korblo-recent-products-v1';
export const MAX_RECENT_PRODUCTS = 12;

const EMPTY: Product[] = [];
let current: Product[] = EMPTY;
let ready: Promise<void> | undefined;
// Steigt bei clearRecentProducts: ein Lesen, das davor begonnen hat, bringt nichts zurück.
let generation = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

// Neuester Eintrag vorne, ohne Doppelte, höchstens 12.
function merge(first: Product[], rest: Product[]): Product[] {
  const seen = new Set<string>();
  return [...first, ...rest].filter((product) => {
    if (seen.has(product.id)) return false;
    seen.add(product.id);
    return true;
  }).slice(0, MAX_RECENT_PRODUCTS);
}

function parse(raw: string | null): Product[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Product => typeof item?.id === 'string' && typeof item?.name === 'string')
      .map((product) => ({ ...product, prices: [], history: [] }));
  } catch {
    return [];
  }
}

// Liest den gespeicherten Stand einmal; Einträge aus dieser Sitzung bleiben vorne.
function load(): Promise<void> {
  if (!ready) {
    const started = generation;
    ready = AsyncStorage.getItem(RECENT_PRODUCTS_KEY).then((raw) => {
      const stored = parse(raw);
      if (started !== generation || !stored.length) return;
      current = merge(current, stored);
      emit();
    }, () => undefined);
  }
  return ready;
}

function save() {
  // Erst nach dem Lesen schreiben, sonst gingen ältere Einträge verloren. Fehler still ignorieren.
  void load().then(() => AsyncStorage.setItem(RECENT_PRODUCTS_KEY, JSON.stringify(current))).catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => {
    listeners.delete(listener);
  };
}

// Merkt sich ein geöffnetes Produkt als Schnappschuss ohne Preise: die Preise kommen beim Zeigen
// immer frisch aus den Daten (getProduct), der Schnappschuss nur, falls das Produkt dort fehlt.
export function rememberViewedProduct(product: Product) {
  if (current[0]?.id === product.id) return;
  current = merge([{ ...product, prices: [], history: [] }], current);
  emit();
  save();
}

export function clearRecentProducts() {
  generation += 1;
  ready = Promise.resolve();
  current = EMPTY;
  emit();
  void AsyncStorage.removeItem(RECENT_PRODUCTS_KEY).catch(() => undefined);
}

export function useRecentProducts(): Product[] {
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}
