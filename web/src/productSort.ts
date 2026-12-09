import type { GroceryProduct, PriceObservation } from "./data";

// Sortierung der Artikel bei „Preise vergleichen“ (Konzept „WebApp“). Artikel ohne Preis stehen immer hinten,
// bei Gleichstand bleibt die bisherige Reihenfolge (stabil).
export type SortMode = "recommended" | "unit_price" | "price" | "newest";

export const SORT_OPTIONS: Array<{ id: SortMode; label: string }> = [
  { id: "recommended", label: "Empfohlen" },
  { id: "unit_price", label: "Grundpreis" },
  { id: "price", label: "Preis" },
  { id: "newest", label: "Neueste Beobachtung" }
];

export function isSortMode(value: unknown): value is SortMode {
  return SORT_OPTIONS.some((option) => option.id === value);
}

function sortKey(price: PriceObservation, mode: SortMode): number {
  if (mode === "price") return price.price;
  if (mode === "unit_price") return price.unitPrice ?? price.price;
  const time = Date.parse(price.observedAt);
  return Number.isFinite(time) ? -time : Number.POSITIVE_INFINITY;
}

export function sortProducts(
  products: GroceryProduct[],
  mode: SortMode,
  priceOf: (product: GroceryProduct) => PriceObservation | undefined
): GroceryProduct[] {
  if (mode === "recommended") return products;
  return products
    .map((product, index) => {
      const price = priceOf(product);
      return { product, index, key: price ? sortKey(price, mode) : Number.POSITIVE_INFINITY };
    })
    .sort((left, right) => left.key - right.key || left.index - right.index)
    .map((entry) => entry.product);
}
