// Favoriten und Einkaufsmodus wie in der Android-App (mobile/src/components/list-favorites.tsx,
// mobile/src/app/einkaufsmodus.tsx). Beides bleibt nur in diesem Browser, wie Favoriten in den Apps auf dem Gerät.

import type { GroceryProduct } from "./data";
import type { ListPlan, PlanItem, StoreId } from "./listPlan";

export const FAVORITES_KEY = "korblo-favorites-v1";
export const CHECKED_KEY = "korblo-shopping-checked-v1";
const MAX_FAVORITES = 200;

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string, store: Store | null): unknown {
  try {
    return JSON.parse(store?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown, store: Store | null) {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

const strings = (value: unknown) => Array.isArray(value)
  ? value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
  : [];

// Favoriten: neueste zuerst.
export function loadFavorites(store: Store | null = storage()): string[] {
  return strings(readJson(FAVORITES_KEY, store));
}

export function saveFavorites(ids: string[], store: Store | null = storage()) {
  writeJson(FAVORITES_KEY, ids.slice(0, MAX_FAVORITES), store);
}

export function toggleFavorite(ids: string[], productId: string): string[] {
  return ids.includes(productId) ? ids.filter((id) => id !== productId) : [productId, ...ids];
}

// Abgehakte Artikel je Korb („browser“ ohne Konto, sonst die ID des Korbs), damit ein Neuladen im Markt nichts verliert.
export type CheckedByList = Record<string, string[]>;

export function loadChecked(store: Store | null = storage()): CheckedByList {
  const value = readJson(CHECKED_KEY, store);
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, ids]) => [key, strings(ids)]));
}

export function saveChecked(checked: CheckedByList, store: Store | null = storage()) {
  const compact = Object.fromEntries(Object.entries(checked).filter(([, ids]) => ids.length));
  writeJson(CHECKED_KEY, compact, store);
}

export function toggleChecked(checked: CheckedByList, listKey: string, productId: string): CheckedByList {
  const current = checked[listKey] ?? [];
  const next = current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId];
  return { ...checked, [listKey]: next };
}

// Artikel eines Markts nach Kategorie (Gang), in der Reihenfolge der Kategorien; Unbekanntes zuletzt.
export function byCategory(items: PlanItem[], categoryOrder: string[]): Array<{ category: string; items: PlanItem[] }> {
  const groups = new Map<string, PlanItem[]>();
  for (const item of items) {
    const category = categoryOrder.includes(item.product.category) ? item.product.category : "Sonstiges";
    groups.set(category, [...(groups.get(category) ?? []), item]);
  }
  const order = [...categoryOrder.filter((id) => id !== "Sonstiges"), "Sonstiges"];
  return order.flatMap((category) => groups.has(category) ? [{ category, items: groups.get(category)! }] : []);
}

// Ergebnis „Einkauf erledigt“: Artikel, geschätzte Summe der abgehakten Artikel, Artikel ohne Preis.
export type TripSummary = { itemCount: number; total: number; unpricedCount: number; storeIds: StoreId[] };

export function tripSummary(plan: ListPlan, checkedIds: string[]): TripSummary {
  const done = plan.items.filter((item) => checkedIds.includes(item.productId));
  return {
    itemCount: done.length,
    total: done.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0),
    unpricedCount: done.filter((item) => item.lineTotal === undefined).length,
    storeIds: plan.storeIds
  };
}

// Favoriten in gespeicherter Reihenfolge, nur bekannte Produkte.
export function favoriteProducts(ids: string[], products: GroceryProduct[]): GroceryProduct[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return ids.flatMap((id) => {
    const product = byId.get(id);
    return product ? [product] : [];
  });
}
