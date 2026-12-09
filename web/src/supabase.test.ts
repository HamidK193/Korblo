import { describe, expect, it } from "vitest";
import {
  buildVariantProductId,
  catalogArticleFacts,
  explicitBrandType,
  mapProducts,
  withCatalogFacts,
  type PriceObservationRow,
  type ProductRow
} from "./supabase";

describe("stabile Produktvarianten", () => {
  it("behält die Katalog-ID nur für die echte Basisvariante", () => {
    expect(buildVariantProductId("milk_15", "milk 1 l", true)).toBe("milk_15");
    expect(buildVariantProductId("milk_15", "andere milch 1 l", false)).toMatch(/^milk_15__/);
  });

  it("ändert die Varianten-ID nicht durch eine andere Sortierreihenfolge", () => {
    const before = buildVariantProductId("milk_15", "milk_15 milbona h milch 1 l", false);
    const after = buildVariantProductId("milk_15", "milk_15 milbona h milch 1 l", false);

    expect(after).toBe(before);
  });
});

describe("Produktgruppierung", () => {
  const baseProduct: ProductRow = {
    id: "quark_500",
    name: "Magerquark",
    category: "Milch, Molkerei & Eier",
    package_size: "500 g"
  };

  function observed(overrides: Partial<PriceObservationRow> & Pick<PriceObservationRow, "id" | "product_name" | "retailer_name" | "price">): PriceObservationRow {
    return {
      product_id: "quark_500",
      unit_price: null,
      unit: null,
      observed_at: "2026-08-29T08:00:00Z",
      source: "Test",
      source_url: null,
      confidence: 1,
      ...overrides
    };
  }

  it("bündelt bestätigte Eigenmarken, ohne die Merkmale des Suchprodukts zu erben", () => {
    const verified = { article_review_status: "verified" as const, comparison_key: "group:quark", package: { amount: "500", unit: "g", count: 1, total: "500", original: "500 g" } };
    const products = mapProducts([baseProduct], [
      observed({ ...verified, article_id: "a", id: "lidl", product_name: "Milbona Magerquark 500 g", brand_name: "Milbona", brand_type: "private_label", retailer_name: "Lidl", price: 1.19 }),
      observed({ ...verified, article_id: "b", id: "rewe", product_name: "ja! Magerquark 500 g", brand_name: "ja!", brand_type: "private_label", retailer_name: "Rewe", price: 1.29 }),
      observed({ ...verified, article_id: "c", id: "kaufland", product_name: "K-Classic Magerquark 500 g", brand_name: "K-Classic", brand_type: "private_label", retailer_name: "Kaufland", price: 1.09 })
    ]);

    expect(products).toHaveLength(2);
    expect(products[0]).toMatchObject({ id: "quark_500", name: "Magerquark", packageSize: "500 g" });
    expect(products[0].prices).toHaveLength(0);
    expect(products.find(product => product.id === "group:quark")?.prices).toHaveLength(3);
    // Filter „Eigenmarke“: Markenart aus der Spalte brand_type der Preise.
    expect(products.find(product => product.id === "group:quark")?.brandType).toBe("private_label");
  });

  it("legt eine echte Herstellermarke als eigene Produktvariante an", () => {
    const chips: ProductRow = { id: "chips_175", name: "Kartoffelchips", category: "Süßes & Snacks", package_size: "175 g" };
    const products = mapProducts([chips], [
      observed({ id: "private", product_id: "chips_175", product_name: "Snack Day Chips Paprika 175 g", brand_name: "Snack Day", brand_type: "private_label", retailer_name: "Lidl", price: 1.19 }),
      observed({ id: "brand", product_id: "chips_175", product_name: "funny-frisch Chipsfrisch Oriental 175 g", brand_name: "funny-frisch", brand_type: "manufacturer", retailer_name: "Rewe", price: 1.49 })
    ]);

    expect(products).toHaveLength(3);
    expect(products.find((product) => product.id === "chips_175")?.name).toBe("Kartoffelchips");
    expect(products.find((product) => product.brand === "funny-frisch")?.name).toBe("funny-frisch Chipsfrisch Oriental 175 g");
    expect(products.find((product) => product.id === "chips_175")?.prices).toHaveLength(0);
  });

  it("does not merge multipacks with the first inner package", () => {
    const products = mapProducts([baseProduct], [
      observed({ id: "multi", product_name: "Milbona Magerquark 2 × 500 g", retailer_name: "Lidl", price: 2.39 }),
      observed({ id: "single", product_name: "Milbona Magerquark 500 g", retailer_name: "Lidl", price: 1.29 })
    ]);
    expect(products.find((product) => product.prices.some(price => price.id === "single"))?.packageSize).toBe("500 g");
    expect(products.find((product) => product.packageSize === "2 × 500 g")?.prices.map((price) => price.id)).toEqual(["multi"]);
  });

  it("keeps a verified article ID across retailers and different source slots", () => {
    const verified = { article_id: "global-joy", article_name: "Kinder Joy", article_review_status: "verified" as const,
      package: { amount: "20", unit: "g", count: 1, total: "20", original: "20 g" } };
    const rows = [
      observed({ ...verified, id: "one", product_name: "Kinder Joy", retailer_name: "Lidl", price: 1.2 }),
      observed({ ...verified, id: "two", product_id: "another-slot", product_name: "Kinder Joy", retailer_name: "Rewe", price: 1.3 })
    ];
    const products = mapProducts([baseProduct, { ...baseProduct, id: "another-slot" }], rows);
    expect(products.find(product => product.id === "article:global-joy")?.prices).toHaveLength(2);
    const corrected = mapProducts([baseProduct], [{ ...rows[0], id: "new-price", product_name: "Changed source title" }]);
    expect(corrected.find(product => product.prices.length)?.id).toBe("article:global-joy");
    expect(corrected.find(product => product.prices.length)?.prices[0].storeLocation).toBe("Standort nicht belegt");
  });

  it("zeigt je Karte Titel, Packung, Preis, Grundpreis und Datum desselben Artikels (Prospekt-Typen)", () => {
    // Live-Daten 09.12.2026: „type:ketchup_500“ bündelte Hela 800 ml und Heinz 400 ml; die Karte zeigte
    // „Heinz 400 ml“ mit dem Grundpreis 2,49 €/l der Hela-Flasche.
    const ketchup: ProductRow = { id: "ketchup_500", name: "Ketchup", category: "Kochen & Backen", package_size: "500 ml" };
    const type = { article_review_status: "verified" as const, comparison_key: "type:ketchup_500", unit: "l" };
    const pack = (ml: number) => ({ amount: String(ml), unit: "ml", count: 1, total: String(ml), original: `${ml} ml` });
    const products = mapProducts([ketchup], [
      observed({ ...type, id: "heinz", product_id: ketchup.id, article_id: "heinz-400", product_name: "Heinz Tomato Ketchup", package: pack(400),
        retailer_name: "Rewe", price: 1.99, unit_price: 4.98, observed_at: "2026-12-05T08:00:00Z" }),
      observed({ ...type, id: "hela", product_id: ketchup.id, article_id: "hela-800", product_name: "Ketchup Hela", package: pack(800),
        retailer_name: "Edeka", price: 1.99, unit_price: 2.49, observed_at: "2026-12-08T08:00:00Z" })
    ]);
    const priced = products.filter((product) => product.prices.length);
    expect(priced.map((product) => [product.id, product.name, product.packageSize, product.prices.map((price) => price.id)])).toEqual([
      ["article:heinz-400", "Heinz Tomato Ketchup", "400 ml", ["heinz"]],
      ["article:hela-800", "Ketchup Hela", "800 ml", ["hela"]]
    ]);
    for (const product of priced) {
      const [price] = product.prices;
      const millilitres = Number(product.packageSize.replace(/\D/g, ""));
      expect(price.unitPrice).toBeCloseTo(price.price / (millilitres / 1000), 1);
    }
  });

  it("classifies banana sweets before fruit and avoids ice inside rice", () => {
    const banana: ProductRow = { id: "bananas_1kg", name: "Bio Bananen lose", category: "Obst & Gemüse", package_size: "1 kg" };
    const products = mapProducts([banana], [
      observed({ id: "sweets", product_id: banana.id, product_name: "Bananen-Süßigkeiten 200 g", retailer_name: "Lidl", price: 1.99 }),
      observed({ id: "chocolate", product_id: banana.id, product_name: "Schoko-Bananen 200 g", retailer_name: "Lidl", price: 1.99 })
    ]);
    expect(products.filter((product) => product.prices.length).map((product) => product.category)).toEqual(["Süßes & Snacks", "Süßes & Snacks"]);
    const rice = mapProducts([{ id: "rice_1kg", name: "Basmati Reis", category: "Kochen & Backen", package_size: "1 kg" }], [
      observed({ id: "rice", product_id: "rice_1kg", product_name: "Oryza Basmati Reis 1 kg", retailer_name: "Rewe", price: 2.99 })
    ]);
    expect(rice.find((product) => product.prices.length)?.category).toBe("Kochen & Backen");
  });

  it("zieht Saft, Konfitüre und Wurst nicht wegen eines Obst- oder Gemüsenamens zu Obst & Gemüse", () => {
    const pack = (original: string) => ({ amount: "1", unit: "g", count: 1, total: "1", original });
    const juice: ProductRow = { id: "gtin_4003240924002", name: "albi Banane", category: "Getränke", package_size: "1 l" };
    const lyoner: ProductRow = { id: "gtin_4013832344279", name: "Wolf Paprika Lyoner", category: "Fleisch, Wurst & Fisch", package_size: "125 g" };
    const jam: ProductRow = { id: "jam_450", name: "Erdbeerkonfitüre", category: "Frühstück", package_size: "450 g" };
    const products = mapProducts([juice, lyoner, jam], [
      observed({ id: "juice", product_id: juice.id, article_id: "a1", article_review_status: "verified", package: pack("1000 ml"), product_name: "albi Banane", retailer_name: "Netto", price: 2.49 }),
      observed({ id: "orange", product_id: juice.id, product_name: "albi Mango-Maracuja-Orange 1 l", retailer_name: "Netto", price: 2.49 }),
      observed({ id: "lyoner", product_id: lyoner.id, article_id: "a2", article_review_status: "verified", package: pack("125 g"), product_name: "Wolf Paprika Lyoner", retailer_name: "Netto", price: 1.49 }),
      observed({ id: "jam", product_id: jam.id, article_id: "a3", article_review_status: "verified", package: pack("225 g"), product_name: "Zentis Smile Konfitüre Erdbeere", retailer_name: "Rewe", price: 2.49 })
    ]);
    const categoryOf = (priceId: string) =>
      products.find((product) => product.prices.some((price) => price.id === priceId))?.category;

    expect(categoryOf("juice")).toBe("Getränke");
    expect(categoryOf("orange")).toBe("Getränke");
    expect(categoryOf("lyoner")).toBe("Fleisch, Wurst & Fisch");
    expect(categoryOf("jam")).toBe("Frühstück");
  });

  it("ordnet erkannte Angebotsvarianten den neuen Korblo-Kategorien zu", () => {
    const products = mapProducts([baseProduct], [
      observed({ id: "gouda", product_name: "Milbona Gouda jung 400 g", retailer_name: "Lidl", price: 2.49 }),
      observed({ id: "cake", product_name: "Marmor Rührkuchen 400 g", retailer_name: "Lidl", price: 1.99 }),
      observed({ id: "wurst", product_name: "Rügenwalder Teewurst 125 g", retailer_name: "Rewe", price: 1.79 })
    ]);
    const categoryOf = (priceId: string) =>
      products.find((product) => product.prices.some((price) => price.id === priceId))?.category;

    expect(categoryOf("gouda")).toBe("Käse");
    expect(categoryOf("cake")).toBe("Brot & Backwaren");
    expect(categoryOf("wurst")).toBe("Fleisch, Wurst & Fisch");
  });
});

describe("Markenart und Siegel für die Filter", () => {
  it("nimmt die Markenart aus brand_type, ohne am Namen zu raten", () => {
    expect(explicitBrandType([{ brand_type: "unknown" }, { brand_type: "private_label" }])).toBe("private_label");
    expect(explicitBrandType([{ brand_type: "manufacturer" }, { brand_type: null }])).toBe("manufacturer");
    expect(explicitBrandType([{ brand_type: "manufacturer" }, { brand_type: "private_label" }])).toBeUndefined();
    expect(explicitBrandType([{ brand_type: "unknown" }, {}])).toBeUndefined();
  });

  it("liest Bio-Siegel und Markenart aus public_catalog_articles", () => {
    const row = {
      article_id: "a",
      image_url: null,
      image_thumb_url: null,
      image_source_url: null,
      image_license: null,
      image_attribution: null
    };
    expect(catalogArticleFacts({ ...row, labels_tags: ["en:organic"], brand_type: "private_label" }))
      .toEqual({ image: undefined, labels: ["en:organic"], brandType: "private_label" });
    expect(catalogArticleFacts({ ...row, labels_tags: null, brand_type: "unknown" }))
      .toEqual({ image: undefined, labels: [], brandType: undefined });

    const product = { id: "p", name: "Vollmilch", category: "Milch, Molkerei & Eier", packageSize: "1 l", symbolName: "cart", prices: [] };
    expect(withCatalogFacts(product, { labels: ["en:organic"], brandType: "manufacturer" }))
      .toMatchObject({ labels: ["en:organic"], brandType: "manufacturer" });
    // Eine eindeutige Markenart der Preise bleibt.
    expect(withCatalogFacts({ ...product, brandType: "private_label" }, { labels: [], brandType: "manufacturer" }).brandType)
      .toBe("private_label");
  });
});
