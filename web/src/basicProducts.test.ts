import { describe, expect, it } from "vitest";
import type { BasicOffer } from "./basics";
import { BASIC_CATEGORY_SLUGS, basicPriceNote, basicProduct, isBasicProduct, onlyBasicProducts, typeName } from "./basicProducts";

const offer = (overrides: Partial<BasicOffer>): BasicOffer => ({
  id: "o1",
  basicType: "quark_500",
  productName: "Magerquark",
  brandName: "Milbona",
  retailerName: "Lidl",
  price: 0.79,
  comparablePrice: 0.79,
  referenceAmount: 500,
  referenceUnit: "g",
  packageLabel: "500 g",
  observedAt: "2026-12-08",
  validUntil: null,
  regularPrice: null,
  requiresApp: false,
  appName: null,
  ...overrides
});

describe("basicProduct", () => {
  const quark = { id: "quark_500", name: "Speisequark · 500 g", referenceAmount: 500, referenceUnit: "g" };

  it("turns a basic type into a normal product with category, size and one price per chain", () => {
    const product = basicProduct(quark, [
      offer({}),
      offer({ id: "o2", price: 0.69, comparablePrice: 1.38, packageLabel: "250 g", productName: "Speisequark", brandName: "Gutes Land", retailerName: "Netto Marken-Discount" }),
      offer({ id: "o3", retailerName: "Hofladen Beispiel", comparablePrice: 0.5 })
    ], { includeAppOffers: false });
    expect(product).toMatchObject({ id: "quark_500", name: "Speisequark", category: "Milch, Molkerei & Eier", packageSize: "500\u00a0g", basicType: true });
    expect(product.prices.map((price) => [price.retailer, price.price, price.productName])).toEqual([
      ["Lidl", 0.79, "Milbona Magerquark"],
      ["Netto Marken-Discount", 1.38, "Gutes Land Speisequark (250 g für 0,69\u00a0€)"]
    ]);
  });

  it("scales the regular price to the reference amount and marks sales", () => {
    const product = basicProduct(quark, [offer({ price: 0.5, comparablePrice: 1, regularPrice: 0.75, packageLabel: "250 g" })], { includeAppOffers: true });
    expect(product.prices[0]).toMatchObject({ price: 1, regularPrice: 1.5, offerType: "sale" });
  });

  it("keeps the type names short and knows a category for every basic type", () => {
    expect(typeName("Bananen (je kg)")).toBe("Bananen");
    expect(typeName("Nudeln Hartweizen · 500 g")).toBe("Nudeln Hartweizen");
    expect(Object.keys(BASIC_CATEGORY_SLUGS)).toHaveLength(70);
  });
});

describe("onlyBasicProducts", () => {
  it("keeps product types and drops single articles", () => {
    const products = [
      { id: "water_15l" },
      { id: "water_sparkling_15l", basicType: true },
      { id: "gtin_4001234567890" },
      { id: "6f1c2d3e-0000-4000-8000-000000000000" },
      // Standardprodukt ohne Produkttyp (Backpulver hat keine Basics-Regel)
      { id: "baking_powder" },
      // Eigenschaften des Objekts sind keine Typen
      { id: "toString" }
    ];
    expect(onlyBasicProducts(products).map((product) => product.id)).toEqual(["water_15l", "water_sparkling_15l"]);
    expect(isBasicProduct({ id: "dishwasher_tabs_40" })).toBe(true);
  });
});

describe("basicPriceNote", () => {
  const basic = { id: "chicken_breast_400", name: "Hähnchenbrust · 400 g", referenceAmount: 400, referenceUnit: "g" };

  it("abweichende Packung: „umgerechnet auf 400 g“", () => {
    const product = basicProduct(basic, [offer({ basicType: "chicken_breast_400", price: 6.99, comparablePrice: 2.8, packageLabel: "1 kg" })], { includeAppOffers: false });
    expect(product.prices[0].price).toBe(2.8);
    expect(product.prices[0].packagePrice).toBe(6.99);
    expect(basicPriceNote("400 g", product.prices[0])).toBe("umgerechnet auf 400 g");
    expect(product.prices[0].productName).toContain("1 kg für");
  });

  it("gleiche Packung: nur die Menge", () => {
    const product = basicProduct(basic, [offer({ basicType: "chicken_breast_400", price: 3.49, comparablePrice: 3.49, packageLabel: "400 g" })], { includeAppOffers: false });
    expect(product.prices[0].packagePrice).toBeUndefined();
    expect(basicPriceNote("400 g", product.prices[0])).toBe("400 g");
  });
});
