// Im Browser gemerkt: zuletzt angesehene Produkte, zuletzt gesuchte Wörter und die Ansicht (Kacheln oder Liste).
// Wie auf dem iPhone nur auf diesem Gerät, nichts geht an den Server (docs/APP_ABGLEICH.md, Start Punkt 5).

export const RECENT_PRODUCTS_KEY = "korblo-recent-products-v1";
export const RECENT_SEARCHES_KEY = "korblo-recent-searches-v1";
export const VIEW_MODE_KEY = "korblo-view-v1";
export const MAX_RECENT_PRODUCTS = 12;
export const MAX_RECENT_SEARCHES = 8;

export type ViewMode = "grid" | "list";

type Store = Pick<Storage, "getItem" | "setItem">;

function storage(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readList(key: string, store = storage()): string[] {
  try {
    const value: unknown = JSON.parse(store?.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[], store = storage()) {
  try {
    store?.setItem(key, JSON.stringify(list));
  } catch {
    // Ohne Speicher gilt die Liste nur bis zum Neuladen.
  }
}

// Neuester Eintrag vorne, ohne Doppelte, höchstens `max` Einträge.
export function pushRecent(list: string[], entry: string, max: number, same = (left: string, right: string) => left === right) {
  return [entry, ...list.filter((item) => !same(item, entry))].slice(0, max);
}

export const loadRecentProducts = (store?: Store) => readList(RECENT_PRODUCTS_KEY, store ?? storage());
export const saveRecentProducts = (ids: string[], store?: Store) => writeList(RECENT_PRODUCTS_KEY, ids, store ?? storage());
export const loadRecentSearches = (store?: Store) => readList(RECENT_SEARCHES_KEY, store ?? storage());
export const saveRecentSearches = (terms: string[], store?: Store) => writeList(RECENT_SEARCHES_KEY, terms, store ?? storage());

// Suchwörter ohne Rücksicht auf Groß- und Kleinschreibung als gleich zählen („Milch“ = „milch“).
export const sameTerm = (left: string, right: string) => left.trim().toLocaleLowerCase("de-DE") === right.trim().toLocaleLowerCase("de-DE");

export function loadViewMode(store?: Store): ViewMode {
  try {
    return (store ?? storage())?.getItem(VIEW_MODE_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function saveViewMode(mode: ViewMode, store?: Store) {
  try {
    (store ?? storage())?.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // nur Komfort
  }
}
