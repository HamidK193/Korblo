import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import { isSortMode, sortProducts } from "./productSort";

const product = (id: string) => ({ id }) as GroceryProduct;
const price = (value: number, observedAt: string, unitPrice?: number) =>
  ({ id: `p-${value}`, price: value, unitPrice, observedAt }) as PriceObservation;

const items = [product("a"), product("b"), product("c"), product("d")];
const prices: Record<string, PriceObservation | undefined> = {
  a: price(2.5, "2026-12-01", 5),
  b: price(1.2, "2026-12-08", 6),
  c: undefined,
  d: price(1.9, "2026-12-05")
};
const priceOf = (item: GroceryProduct) => prices[item.id];
const ids = (list: GroceryProduct[]) => list.map((item) => item.id).join("");

describe("sortProducts", () => {
  it("lässt „Empfohlen“ unverändert", () => {
    expect(ids(sortProducts(items, "recommended", priceOf))).toBe("abcd");
  });

  it("sortiert nach Preis, Artikel ohne Preis hinten", () => {
    expect(ids(sortProducts(items, "price", priceOf))).toBe("bdac");
  });

  it("sortiert nach Grundpreis und nimmt sonst den Preis", () => {
    expect(ids(sortProducts(items, "unit_price", priceOf))).toBe("dabc");
  });

  it("zeigt die neueste Beobachtung zuerst", () => {
    expect(ids(sortProducts(items, "newest", priceOf))).toBe("bdac");
  });

  it("erkennt gültige Sortierungen", () => {
    expect(isSortMode("price")).toBe(true);
    expect(isSortMode("teuer")).toBe(false);
  });
});
