import { describe, expect, it } from "vitest";
import { appendArticles, comparableBasic, lowestBasicOffers, pricedFirst, unpricedCatalogExtras } from "./unpriced";

const water = { id: "water_15l", name: "Mineralwasser still · 1,5 l", referenceAmount: 1500, referenceUnit: "ml", minComparablePrice: 0.19 };
const butter = { id: "butter_250", name: "Butter · 250 g", referenceAmount: 250, referenceUnit: "g", minComparablePrice: 1.99 };

const article = (id: string, hasObservedPrice: boolean | null, productId = `p-${id}`) => ({ article_id: id, product_id: productId, hasObservedPrice });

describe("pricedFirst", () => {
  it("puts priced items first and keeps the order within both groups", () => {
    const items = [
      { name: "A", priced: false },
      { name: "B", priced: true },
      { name: "C", priced: false },
      { name: "D", priced: true }
    ];
    expect(pricedFirst(items, (item) => item.priced).map((item) => item.name)).toEqual(["B", "D", "A", "C"]);
  });

  it("does not change the input", () => {
    const items = [1, 2, 3];
    pricedFirst(items, (value) => value === 3);
    expect(items).toEqual([1, 2, 3]);
  });
});

describe("comparableBasic", () => {
  const lowest = { water_15l: { price: 0.19, observedAt: "2026-12-03" } };

  it("names the basics type with the cheapest comparable price and that observation's date", () => {
    const result = comparableBasic("water_15l", [butter, water], lowest);
    expect(result?.basicId).toBe("water_15l");
    expect(result?.text.replace(/\s/g, " ")).toBe("Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l");
    expect(result?.observedAt).toBe("2026-12-03");
  });

  it("returns null without type, without matching summary or without a dated observation", () => {
    expect(comparableBasic(null, [water], lowest)).toBeNull();
    expect(comparableBasic(undefined, [water], lowest)).toBeNull();
    expect(comparableBasic("water_sparkling_15l", [water], lowest)).toBeNull();
    expect(comparableBasic("water_15l", [water], {})).toBeNull();
  });
});

describe("lowestBasicOffers", () => {
  it("takes price and date of the observation with the smallest comparable price, not the newest one", () => {
    const result = lowestBasicOffers({
      water_15l: [
        { comparablePrice: 0.25, observedAt: "2026-12-08" },
        { comparablePrice: 0.19, observedAt: "2026-11-30" },
        { comparablePrice: 0.22, observedAt: "2026-12-05" }
      ],
      butter_250: []
    });
    expect(result).toEqual({ water_15l: { price: 0.19, observedAt: "2026-11-30" } });
  });

  it("prefers the newer observation when two share the lowest price", () => {
    const result = lowestBasicOffers({
      butter_250: [
        { comparablePrice: 1.99, observedAt: "2026-12-01" },
        { comparablePrice: 1.99, observedAt: "2026-12-04" }
      ]
    });
    expect(result.butter_250).toEqual({ price: 1.99, observedAt: "2026-12-04" });
  });
});

describe("catalog merging", () => {
  it("appends a page without duplicates", () => {
    const merged = appendArticles([article("a", false), article("b", true)], [article("b", true), article("c", false), article("c", false)]);
    expect(merged.map((item) => item.article_id)).toEqual(["a", "b", "c"]);
  });

  it("keeps only unpriced articles that are not already listed", () => {
    const articles = [
      article("a1", false),
      article("a2", true),
      article("a3", null),
      article("A4", false),
      article("a5", false, "butter_250"),
      article("a6", false),
      article("a6", false)
    ];
    const shown = [{ id: "x", articleId: "a4" }, { id: "butter_250" }];
    expect(unpricedCatalogExtras(articles, shown).map((item) => item.article_id)).toEqual(["a1", "a6"]);
  });
});
