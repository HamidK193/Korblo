import { chainForRetailer, chainForStoredId, chains, type ChainId } from "./chains";
import type { GroceryProduct } from "./data";

// „Meine Märkte“ (docs/SUCHE.md, Filter „Märkte“): welche Standardketten im Preisvergleich, auf den Karten und
// im Einkaufsplan der Liste zählen – wie die aktiven Märkte der Android-App, dauerhaft im Browser gespeichert.
// Standard: alle. Netto ist eine Kette (beide Händler). Mindestens ein Markt bleibt an.
// Gespeichert werden die ausgeschalteten Ketten, damit eine neue Standardkette von selbst mitzählt.

export const MY_MARKETS_STORAGE_KEY = "korblo-my-markets-v1";

export type MarketSelection = ReadonlySet<ChainId>;

export const allMarkets = (): Set<ChainId> => new Set(chains.map((chain) => chain.id));

export function isAllMarkets(selection: MarketSelection): boolean {
  return chains.every((chain) => selection.has(chain.id));
}

// Gespeicherter Wert → Auswahl; Unlesbares, Unbekanntes oder „alle aus“ ergibt alle Märkte.
// Ältere Kennungen (`netto_dansk`, `aldi_sued`) gelten für ihre Kette.
export function parseMyMarkets(raw: string | null | undefined): Set<ChainId> {
  try {
    const value = JSON.parse(raw ?? "null") as { off?: unknown } | null;
    const off = new Set(Array.isArray(value?.off) ? value.off.flatMap((id) => chainForStoredId(id) ?? []) : []);
    const selection = new Set(chains.map((chain) => chain.id).filter((id) => !off.has(id)));
    return selection.size ? selection : allMarkets();
  } catch {
    return allMarkets();
  }
}

export function serializeMyMarkets(selection: MarketSelection): string {
  return JSON.stringify({ off: chains.map((chain) => chain.id).filter((id) => !selection.has(id)) });
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

// Ohne Speicher (privates Fenster, gesperrt) gelten alle Märkte.
export function loadMyMarkets(storage: Storage | undefined = browserStorage()): Set<ChainId> {
  try {
    return parseMyMarkets(storage?.getItem(MY_MARKETS_STORAGE_KEY));
  } catch {
    return allMarkets();
  }
}

// Ohne Speicher gilt die Auswahl nur bis zum Neuladen.
export function saveMyMarkets(selection: MarketSelection, storage: Storage | undefined = browserStorage()) {
  try {
    storage?.setItem(MY_MARKETS_STORAGE_KEY, serializeMyMarkets(selection));
  } catch {
    // nur Komfort
  }
}

// Markt an- oder ausschalten; der letzte eingeschaltete Markt bleibt an.
export function toggleMyMarket(selection: MarketSelection, chainId: ChainId): Set<ChainId> {
  const next = new Set(selection);
  if (next.has(chainId)) {
    if (next.size > 1) next.delete(chainId);
  } else {
    next.add(chainId);
  }
  return next;
}

// Ein Preis zählt, wenn seine Kette gewählt ist. Händler außerhalb der Standardketten entscheidet die Auswahl
// nicht (der Vergleich lässt sie ohnehin weg, Basics-Vergleichspreise behalten sie).
export function isMarketSelected(retailer: string, selection: MarketSelection): boolean {
  const chainId = chainForRetailer(retailer);
  return !chainId || selection.has(chainId);
}

// Artikel nur mit den Preisen der gewählten Märkte; bei „alle“ unverändert.
export function inMyMarkets<T extends Pick<GroceryProduct, "prices">>(product: T, selection: MarketSelection): T {
  if (isAllMarkets(selection)) return product;
  const prices = product.prices.filter((price) => isMarketSelected(price.retailer, selection));
  return prices.length === product.prices.length ? product : { ...product, prices };
}

// Basics-Angebote je Typ nur aus den gewählten Märkten (Startseite, „Vergleichbar: … ab …“).
export function offersInMyMarkets<T extends { retailerName: string }>(
  offersByType: Record<string, T[]>,
  selection: MarketSelection
): Record<string, T[]> {
  if (isAllMarkets(selection)) return offersByType;
  return Object.fromEntries(Object.entries(offersByType).map(([basicType, offers]) => [
    basicType,
    offers.filter((offer) => isMarketSelected(offer.retailerName, selection))
  ]));
}
