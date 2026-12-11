import { describe, expect, it } from "vitest";
import { hasProductInfo, nutritionRows, productInfoFromRow, type OffDetailsRow } from "./productInfo";

const row: OffDetailsRow = {
  gtin: "4000417025005",
  nutriscore_grade: "e",
  nutriments: { "energy-kcal_100g": 539.4, fat_100g: 30.5, "saturated-fat_100g": 18.2, sugars_100g: 56.3, salt_100g: 0.25 },
  labels_tags: ["en:fair-trade", "en:fairtrade-international", "en:green-dot"],
  allergens_tags: ["en:milk", "en:soybeans", "en:unknown"],
  traces_tags: ["en:nuts"],
  ingredients_text: " Zucker, Kakaobutter, Vollmilchpulver ",
  generic_name: "Vollmilchschokolade"
};

describe("productInfo", () => {
  it("translates Open Food Facts tags and keeps only known ones", () => {
    const info = productInfoFromRow(row);
    expect(info).toMatchObject({
      genericName: "Vollmilchschokolade", nutriScore: "E", labels: ["Fairtrade"],
      allergens: ["Milch", "Soja"], traces: ["Schalenfrüchte"], ingredients: "Zucker, Kakaobutter, Vollmilchpulver"
    });
    expect(hasProductInfo(info)).toBe(true);
  });

  it("lists only filled nutrition rows, sub-rows indented", () => {
    const rows = nutritionRows(productInfoFromRow(row).nutrition).map((entry) => [entry.label, entry.value.replace(/ /g, " "), Boolean(entry.indent)]);
    expect(rows).toEqual([
      ["Energie", "539 kcal", false],
      ["Fett", "30,5 g", false],
      ["davon gesättigte Fettsäuren", "18,2 g", true],
      ["davon Zucker", "56,3 g", true],
      ["Salz", "0,25 g", false]
    ]);
  });

  it("treats an empty row as no info", () => {
    const empty = productInfoFromRow({ gtin: "1", nutriscore_grade: "x", nutriments: {}, labels_tags: null, allergens_tags: [], traces_tags: null, ingredients_text: " ", generic_name: null });
    expect(hasProductInfo(empty)).toBe(false);
  });
});
