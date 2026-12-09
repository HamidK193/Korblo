import { describe, expect, it } from "vitest";
import { appendArticles, comparableBasic, pricedFirst, unpricedCatalogExtras } from "./unpriced";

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
  it("names the basics type with the cheapest comparable price", () => {
    const result = comparableBasic("water_15l", [butter, water]);
    expect(result?.basicId).toBe("water_15l");
    expect(result?.text.replace(/\s/g, " ")).toBe("Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l");
  });

  it("returns null without type or without matching summary", () => {
    expect(comparableBasic(null, [water])).toBeNull();
    expect(comparableBasic(undefined, [water])).toBeNull();
    expect(comparableBasic("water_sparkling_15l", [water])).toBeNull();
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
