import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import { HOME_CATEGORY_ROWS, categoryRow, hasImage, reducedRow, type HomeItem } from "./homeRows";

function item(id: string, options: { category?: string; image?: boolean; price?: number; regular?: number; day?: number } = {}): HomeItem {
  const product: GroceryProduct = {
    id,
    name: id,
    category: options.category ?? "Getränke",
    packageSize: "1 l",
    symbolName: "",
    imageUrl: options.image === false ? undefined : `https://example.org/${id}.webp`,
    prices: []
  };
  const price: PriceObservation = {
    id: `${id}-p`,
    retailer: "Lidl",
    storeLocation: "",
    price: options.price ?? 1,
    regularPrice: options.regular,
    observedAt: `2026-12-${String(options.day ?? 10).padStart(2, "0")}T08:00:00Z`,
    source: "kaufda",
    sourceDetail: "",
    confidence: 0.8,
    offerType: "sale"
  };
  return { product, price };
}

describe("Startseite: Reihen nur mit Bild", () => {
  it("erkennt Karten ohne Bild (Schrift-Kachel)", () => {
    expect(hasImage(item("a").product)).toBe(true);
    expect(hasImage(item("b", { image: false }).product)).toBe(false);
  });

  it("„Stark reduziert“ sortiert nach Rabatt, ohne Bild und ohne Normalpreis fällt weg", () => {
    const rows = reducedRow([
      item("klein", { price: 0.9, regular: 1 }),
      item("gross", { price: 0.5, regular: 1 }),
      item("ohne-bild", { price: 0.1, regular: 1, image: false }),
      item("ohne-normalpreis", { price: 0.5 })
    ]);
    expect(rows.map((row) => row.product.id)).toEqual(["gross", "klein"]);
  });

  it("im Demo-Modus (alle zeigen) bleiben Karten ohne Bild", () => {
    const rows = reducedRow([item("ohne-bild", { price: 0.5, regular: 1, image: false })], () => true);
    expect(rows).toHaveLength(1);
  });

  it("höchstens 12 Karten je Reihe", () => {
    const many = Array.from({ length: 20 }, (_, index) => item(`p${index}`, { price: 0.5, regular: 1 }));
    expect(reducedRow(many)).toHaveLength(12);
  });

  it("Kategorie-Reihe: erst Angebote, dann übrige Preise, ohne Doppelte und ohne Artikel aus Reihen darüber", () => {
    const offers = [
      item("angebot-alt", { category: "Obst & Gemüse", day: 3 }),
      item("angebot-neu", { category: "Obst & Gemüse", day: 9 }),
      item("schon-oben", { category: "Obst & Gemüse", day: 12 }),
      item("andere-kategorie", { category: "Getränke" })
    ];
    const priced = [
      item("preis", { category: "Obst & Gemüse", day: 12 }),
      item("angebot-neu", { category: "Obst & Gemüse", day: 9 }),
      item("preis-ohne-bild", { category: "Obst & Gemüse", image: false })
    ];
    const row = categoryRow("Obst & Gemüse", offers, priced, new Set(["schon-oben"]));
    expect(row.map((entry) => entry.product.id)).toEqual(["angebot-neu", "angebot-alt", "preis"]);
  });

  it("Kategorie-Reihen nutzen echte Kategorien", async () => {
    const { categories } = await import("./data");
    for (const row of HOME_CATEGORY_ROWS) expect(categories.some((category) => category.id === row.categoryId)).toBe(true);
  });
});
