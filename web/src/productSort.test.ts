import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import { SORT_OPTIONS, effectiveSortMode, isSortMode, sortOptions, sortProducts, unitGroups, unitPriceOf } from "./productSort";

const now = new Date("2026-12-09T12:00:00Z");
const product = (id: string, packageSize = "") => ({ id, packageSize }) as GroceryProduct;
const price = (value: number, observedAt: string, unitPrice?: number, unit = "kg") =>
  ({ id: `p-${value}`, price: value, unitPrice, unit: unitPrice ? unit : undefined, observedAt }) as PriceObservation;

const items = [product("a"), product("b"), product("c"), product("d")];
const prices: Record<string, PriceObservation | undefined> = {
  a: price(2.5, "2026-12-01", 5),
  b: price(1.2, "2026-12-08", 6),
  c: undefined,
  d: price(1.9, "2026-10-05")
};
const priceOf = (item: GroceryProduct) => prices[item.id];
const ids = (list: GroceryProduct[]) => list.map((item) => item.id).join("");

describe("sortProducts", () => {
  it("„Empfohlen“: Artikel ohne Preis hinten, frische Preise vor älteren, sonst unverändert", () => {
    expect(ids(sortProducts(items, "recommended", priceOf, { now }))).toBe("abdc");
    const withoutPriceFirst = [product("c"), product("d"), product("a")];
    expect(ids(sortProducts(withoutPriceFirst, "recommended", priceOf, { now }))).toBe("adc");
  });

  it("„Empfohlen“ hält die Suchrelevanz vor der Frische", () => {
    const rank = (item: GroceryProduct) => (item.id === "d" ? 0 : 1);
    expect(ids(sortProducts(items, "recommended", priceOf, { now, rank }))).toBe("dabc");
  });

  it("sortiert nach Preis, Artikel ohne Preis hinten", () => {
    expect(ids(sortProducts(items, "price", priceOf, { now }))).toBe("bdac");
  });

  it("vergleicht Grundpreise nur innerhalb einer Einheit", () => {
    const mixed: Record<string, PriceObservation | undefined> = {
      water: price(0.29, "2026-12-08", 0.19, "l"),
      eggs: price(2.59, "2026-12-08", 0.26, "Stück"),
      salt: price(0.29, "2026-12-08", 0.58, "kg"),
      flour: price(0.89, "2026-12-08", 0.89, "kg"),
      juice: price(1.49, "2026-12-08", 1.49, "l"),
      cola: price(1.29, "2026-12-08", 1.03, "l"),
      none: price(3, "2026-12-08"),
      missing: undefined
    };
    const list = Object.keys(mixed).map((id) => product(id));
    const sorted = sortProducts(list, "unit_price", (item) => mixed[item.id], { now });
    expect(sorted.map((item) => item.id)).toEqual(["water", "cola", "juice", "salt", "flour", "eggs", "none", "missing"]);
    expect(unitGroups(list, (item) => mixed[item.id])).toEqual(["l", "kg", "Stück"]);
  });

  it("rechnet fehlende Grundpreise aus Preis und Packung (Basics je 250 g)", () => {
    expect(unitPriceOf(product("butter", "250 g"), price(0.99, "2026-12-08"))).toEqual({ value: 3.96, unit: "kg" });
    expect(unitPriceOf(product("joghurt", "4 x 125 g"), price(1, "2026-12-08"))).toEqual({ value: 2, unit: "kg" });
    expect(unitPriceOf(product("eier", "10 Stück"), price(2.5, "2026-12-08"))).toEqual({ value: 0.25, unit: "Stück" });
    expect(unitPriceOf(product("pack", "3er Pack"), price(2.5, "2026-12-08"))).toBeUndefined();
  });

  it("zeigt die neueste Beobachtung zuerst", () => {
    expect(ids(sortProducts(items, "newest", priceOf, { now }))).toBe("badc");
  });

  it("„Rabatt“: größter Abstand zum Streichpreis zuerst, ohne Rabatt danach", () => {
    const deals: Record<string, PriceObservation | undefined> = {
      plain: price(1, "2026-12-08"),
      small: { ...price(0.9, "2026-12-08"), regularPrice: 1 },
      big: { ...price(0.5, "2026-12-08"), regularPrice: 1 },
      odd: { ...price(1.2, "2026-12-08"), regularPrice: 1 },
      none: undefined
    };
    const list = ["none", "plain", "small", "odd", "big"].map((id) => product(id));
    expect(sortProducts(list, "discount", (item) => deals[item.id], { now }).map((item) => item.id))
      .toEqual(["big", "small", "plain", "odd", "none"]);
  });

  it("erkennt gültige Sortierungen", () => {
    expect(isSortMode("price")).toBe(true);
    expect(isSortMode("discount")).toBe(true);
    expect(isSortMode("teuer")).toBe(false);
  });

  it("bietet dieselben Namen wie die Apps an", () => {
    expect(SORT_OPTIONS.map((option) => option.label)).toEqual(["Empfohlen", "Preis", "Grundpreis", "Rabatt", "Neueste", "Entfernung"]);
  });

  it("„Entfernung“: nächste Filiale zuerst, gleich weit günstiger zuerst, ohne Filiale und ohne Preis hinten", () => {
    const km: Record<string, number | undefined> = { a: 1.2, b: 0.5, d: 0.5 };
    const rank = (item: GroceryProduct) => (item.id === "c" ? -1 : 0);
    const list = [...items, product("e")];
    const shown: Record<string, PriceObservation | undefined> = { ...prices, e: price(0.5, "2026-12-08") };
    // b (0,5 km, 1,20 €) vor d (0,5 km, 1,90 €), dann a (1,2 km), dann e ohne Filiale, zuletzt c ohne Preis
    expect(ids(sortProducts(list, "distance", (item) => shown[item.id], { now, rank, distanceOf: (item) => km[item.id] }))).toBe("bdaec");
  });

  it("„Entfernung“ ohne Filialen sortiert wie „Empfohlen“", () => {
    expect(ids(sortProducts(items, "distance", priceOf, { now }))).toBe(ids(sortProducts(items, "recommended", priceOf, { now })));
  });
});

describe("Sortierung „Entfernung“ und Standort", () => {
  it("wird nur mit Standort angeboten", () => {
    expect(sortOptions(true).at(-1)?.id).toBe("distance");
    expect(sortOptions(false).map((option) => option.id)).not.toContain("distance");
    expect(sortOptions(false)).toHaveLength(SORT_OPTIONS.length - 1);
  });

  it("fällt ohne Standort auf „Empfohlen“ zurück", () => {
    expect(effectiveSortMode("distance", false)).toBe("recommended");
    expect(effectiveSortMode("distance", true)).toBe("distance");
    expect(effectiveSortMode("price", false)).toBe("price");
    expect(isSortMode("distance")).toBe(true);
  });
});
