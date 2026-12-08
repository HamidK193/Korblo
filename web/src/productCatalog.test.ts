import { describe, expect, it } from "vitest";
import seedProducts from "../../data/standard_products.json";
import taxonomy from "../../data/categories.json";
import { categories, demoProducts } from "./data";
import { cleanProductName, containsRetailerName } from "./productCatalog";

describe("product catalog quality", () => {
  it("loads every central seed product into the local web catalog", () => {
    expect(seedProducts).toHaveLength(77);
    expect(demoProducts).toHaveLength(seedProducts.length);
    expect(new Set(demoProducts.map((product) => product.id))).toEqual(
      new Set(seedProducts.map((product) => product.id))
    );
  });

  it("uses the Korblo main categories from data/categories.json", () => {
    const categoryIds = new Set(categories.map((category) => category.id));
    expect(categories.map((category) => category.id)).toEqual(taxonomy.categories.map((category) => category.name));
    expect(seedProducts.every((product) => categoryIds.has(product.category))).toBe(true);
  });

  it("keeps retailer chains out of displayed product names", () => {
    expect(seedProducts.filter((product) => containsRetailerName(product.name))).toEqual([]);
    expect(demoProducts.filter((product) => containsRetailerName(product.name))).toEqual([]);
    expect(cleanProductName("Lidl: Milbona H-Milch 1,5%" )).toBe("Milbona H-Milch 1,5%");
    expect(cleanProductName("REWE Regional Äpfel")).toBe("Regional Äpfel");
    expect(cleanProductName("Butter bei E-Center")).toBe("Butter");
  });

  // Geändert am 08.12.2026: Keine Symbolfotos mehr für Markenprodukte oder ganze Kategorien.
  // Fotos nur für lose Ware, alles andere zeigt das Kategorie-Symbol.
  it("shows stock photos only for loose produce among the seed products", () => {
    const withPhoto = demoProducts.filter((product) => product.imageUrl).map((product) => product.id).sort();
    expect(withPhoto).toEqual([
      "apples_1kg", "bananas_1kg", "bell_peppers_500", "broccoli_500", "carrots_1kg", "cucumber_each", "eggs_10",
      "lemons_500", "onions_1kg", "oranges_1kg", "pears_1kg", "potatoes_25kg", "salad_each", "strawberries_500",
      "tomatoes_500"
    ]);
    expect(demoProducts.filter((product) => product.imageUrl).every((product) => product.imageKind === "produce")).toBe(true);
  });
});

describe("OSM retailer names in product labels", () => {
  it.each([
    ["Aldi Nord", "Aldi Nord"],
    ["Aldi Süd", "Aldi", "Aldi Süd", "Aldi Sued", "Aldi Sud"],
    ["Lidl", "Lidl"],
    ["Rewe", "Rewe", "Rewe City", "Rewe Center", "Rewe to go"],
    ["Edeka", "Edeka", "E-Center", "E Center", "Edeka Center", "E aktiv Markt", "Edeka Xpress"],
    ["Kaufland", "Kaufland"],
    ["Penny", "Penny"],
    ["Netto Marken-Discount", "Netto", "Netto Marken-Discount", "Netto Marken Discount"],
    ["Netto (Stavenhagen)", "Netto (Stavenhagen)", "Netto Stavenhagen"],
    ["Norma", "Norma"],
    ["Globus", "Globus"],
    ["Marktkauf", "Marktkauf"],
    ["nahkauf", "nahkauf"],
    ["tegut", "tegut", "tegut teo"],
    ["famila", "famila"],
    ["HIT", "HIT"],
    ["dm", "dm", "dm-drogerie markt", "dm drogerie markt", "dm drogeriemarkt"],
    ["Rossmann", "Rossmann", "Rossmann Drogeriemarkt"],
    ["Müller", "Müller", "Mueller", "Müller Drogeriemarkt", "Mueller Drogeriemarkt", "Mueller Drogerie"],
    ["Budni", "Budni", "Budnikowsky"],
    ["denn's Biomarkt", "denns", "denns Biomarkt", "denn s Biomarkt", "denn's Biomarkt"],
    ["Alnatura", "Alnatura", "Alnatura Super Natur Markt"],
    ["BIO COMPANY", "BIO COMPANY"],
    ["basic", "basic", "basic bio", "basic Biomarkt", "basic Bio Supermarkt"]
  ])("removes complete aliases for %s in retailer context", (_retailer, ...aliases) => {
    for (const alias of aliases) {
      const contextualName = `Kartoffeln bei ${alias}`;
      expect(containsRetailerName(contextualName)).toBe(true);
      expect(cleanProductName(contextualName)).toBe("Kartoffeln");
      expect(cleanProductName(`${alias}: Kartoffeln`)).toBe("Kartoffeln");
      expect(cleanProductName(alias)).toBe("Produkt");
    }
  });

  it.each([
    "Bäckerei Müller", "Baeckerei Mueller", "Bäckerei Müller Vollkornbrot",
    "Müller Milch", "Mueller Milch", "basic Müsli", "Schmidt Brot", "Superhit Kekse"
  ])("preserves unrelated product or manufacturer name %s", (name) => {
    expect(containsRetailerName(name)).toBe(false);
    expect(cleanProductName(name)).toBe(name);
  });

  it("does not strip ambiguous chain prefixes from longer retailer names", () => {
    expect(cleanProductName("Brot bei Müller Bäckerei")).toBe("Brot bei Müller Bäckerei");
    expect(cleanProductName("Brot bei basic Bäckerei")).toBe("Brot bei basic Bäckerei");
  });
});