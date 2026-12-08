import { describe, expect, it } from "vitest";
import type { GroceryProduct } from "./data";
import { articleWebId, catalogArticleId, fromListProductId, indexProducts, isTypeId, toListProductId } from "./listIds";

const ARTICLE = "3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f";
const OTHER_ARTICLE = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

function product(id: string, extra: Partial<GroceryProduct> = {}): GroceryProduct {
  return { id, name: id, category: "Milch", packageSize: "1 l", symbolName: "carton", prices: [], ...extra };
}

describe("web basket id → list product id", () => {
  it("maps catalog articles to their plain article id", () => {
    expect(toListProductId(`article:${ARTICLE}`)).toBe(ARTICLE);
    expect(toListProductId("article:")).toBeNull();
  });

  it("keeps standard product types as they are", () => {
    expect(toListProductId("milk_15")).toBe("milk_15");
    expect(isTypeId("milk_15")).toBe(true);
  });

  it("maps web-only variants to their base type", () => {
    expect(toListProductId("milk_15__k3x9a")).toBe("milk_15");
    expect(toListProductId("milk_15__k3x9a", product("milk_15__k3x9a", { sourceProductId: "milk_15" }))).toBe("milk_15");
    expect(isTypeId("milk_15__k3x9a")).toBe(false);
  });

  it("maps comparison groups to the article id of the product", () => {
    expect(toListProductId("group:milch-1l", product("group:milch-1l", { articleId: ARTICLE }))).toBe(ARTICLE);
    expect(toListProductId("group:milch-1l")).toBeNull();
  });

  it("never syncs unverified matches", () => {
    expect(toListProductId("review:abc")).toBeNull();
    expect(toListProductId("milk_15", product("milk_15", { reviewRequired: true }))).toBeNull();
    expect(toListProductId("")).toBeNull();
  });
});

describe("list product id → web basket id", () => {
  const products = [
    product("milk_15"),
    product("milk_15__k3x9a", { sourceProductId: "milk_15" }),
    product(`article:${ARTICLE}`, { articleId: ARTICLE }),
    product("group:butter", { articleId: OTHER_ARTICLE }),
    product("review:x", { articleId: "5b5b5b5b-5b5b-4b5b-8b5b-5b5b5b5b5b5b", reviewRequired: true })
  ];
  const index = indexProducts(products);

  it("finds types by id and articles by their catalog id", () => {
    expect(fromListProductId("milk_15", index)).toBe("milk_15");
    expect(fromListProductId(ARTICLE, index)).toBe(`article:${ARTICLE}`);
    expect(fromListProductId(OTHER_ARTICLE, index)).toBe("group:butter");
  });

  it("finds articles that only appear as a price of a product", () => {
    const priced = indexProducts([product("eggs_10", { prices: [{ articleId: ARTICLE } as GroceryProduct["prices"][number]] })]);
    expect(fromListProductId(ARTICLE, priced)).toBe("eggs_10");
  });

  it("returns nothing for unknown or unverified items", () => {
    expect(fromListProductId("tea_99", index)).toBeUndefined();
    expect(fromListProductId("5b5b5b5b-5b5b-4b5b-8b5b-5b5b5b5b5b5b", index)).toBeUndefined();
  });

  it("prefers the variant chosen on the website when it maps back to the same item", () => {
    expect(fromListProductId("milk_15", index, { preferred: "milk_15__k3x9a" })).toBe("milk_15__k3x9a");
    expect(fromListProductId(ARTICLE, index, { preferred: "milk_15__k3x9a" })).toBe(`article:${ARTICLE}`);
  });

  it("skips basket ids that are already taken", () => {
    expect(fromListProductId("milk_15", index, { taken: new Set(["milk_15"]) })).toBeUndefined();
    expect(fromListProductId(ARTICLE, index, { taken: new Set([`article:${ARTICLE}`]) })).toBeUndefined();
  });

  it("round-trips every syncable basket id", () => {
    for (const item of products.filter((entry) => !entry.reviewRequired && entry.id !== "milk_15__k3x9a")) {
      const listId = toListProductId(item.id, item);
      expect(listId).toBeTruthy();
      expect(fromListProductId(listId!, index)).toBe(item.id);
    }
    expect(fromListProductId(toListProductId("milk_15__k3x9a")!, index, { preferred: "milk_15__k3x9a" })).toBe("milk_15__k3x9a");
  });

  it("recognises catalog ids that can be loaded later", () => {
    expect(articleWebId(ARTICLE)).toBe(`article:${ARTICLE}`);
    expect(catalogArticleId(ARTICLE)).toBe(ARTICLE);
    expect(catalogArticleId("milk_15")).toBeUndefined();
  });
});
