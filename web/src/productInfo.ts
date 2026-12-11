import { supabase } from "./supabase";

// Produktinfos aus Open Food Facts (ODbL 1.0) für Barcode-Artikel: Bezeichnung, Nutri-Score, Siegel, Nährwerte,
// Zutaten, Allergene und Spuren (off_products, gefüllt von backend/jobs/off_details_agent.py). Wie in der App
// (mobile/src/lib/prices.ts); Angaben ohne Gewähr, maßgeblich ist die Packung.

export type Nutrition = {
  energyKcal?: number;
  fat?: number;
  saturatedFat?: number;
  carbs?: number;
  sugar?: number;
  fiber?: number;
  protein?: number;
  salt?: number;
};

export type ProductInfo = {
  gtin: string;
  genericName?: string;
  nutriScore?: "A" | "B" | "C" | "D" | "E";
  labels: string[];
  nutrition: Nutrition;
  ingredients?: string;
  allergens: string[];
  traces: string[];
};

export type OffDetailsRow = {
  gtin: string;
  nutriscore_grade: string | null;
  nutriments: Record<string, number> | null;
  labels_tags: string[] | null;
  allergens_tags: string[] | null;
  traces_tags: string[] | null;
  ingredients_text: string | null;
  generic_name: string | null;
};

const LABELS: Record<string, string> = {
  "en:vegan": "Vegan",
  "en:vegetarian": "Vegetarisch",
  "en:organic": "Bio",
  "en:eu-organic": "Bio",
  "en:no-gmos": "Ohne Gentechnik",
  "en:no-lactose": "Laktosefrei",
  "en:gluten-free": "Glutenfrei",
  "en:fair-trade": "Fairtrade",
  "en:fairtrade-international": "Fairtrade"
};

// Die 14 Hauptallergene der EU (LMIV Anhang II) in den Bezeichnungen von Open Food Facts.
const ALLERGENS: Record<string, string> = {
  "en:gluten": "Gluten",
  "en:crustaceans": "Krebstiere",
  "en:eggs": "Eier",
  "en:fish": "Fisch",
  "en:peanuts": "Erdnüsse",
  "en:soybeans": "Soja",
  "en:milk": "Milch",
  "en:nuts": "Schalenfrüchte",
  "en:celery": "Sellerie",
  "en:mustard": "Senf",
  "en:sesame-seeds": "Sesam",
  "en:sulphur-dioxide-and-sulphites": "Schwefeldioxid und Sulfite",
  "en:lupin": "Lupinen",
  "en:molluscs": "Weichtiere"
};

function mapped(tags: string[] | null | undefined, names: Record<string, string>): string[] {
  return [...new Set((tags ?? []).map((tag) => names[tag]).filter((name): name is string => Boolean(name)))];
}

function value(nutriments: Record<string, number>, key: string): number | undefined {
  const number = nutriments[key];
  return typeof number === "number" && Number.isFinite(number) ? number : undefined;
}

export function productInfoFromRow(row: OffDetailsRow): ProductInfo {
  const n = row.nutriments ?? {};
  const grade = row.nutriscore_grade?.toUpperCase();
  return {
    gtin: row.gtin,
    genericName: row.generic_name?.trim() || undefined,
    nutriScore: grade && grade.length === 1 && "ABCDE".includes(grade) ? (grade as ProductInfo["nutriScore"]) : undefined,
    labels: mapped(row.labels_tags, LABELS),
    nutrition: {
      energyKcal: value(n, "energy-kcal_100g"),
      fat: value(n, "fat_100g"),
      saturatedFat: value(n, "saturated-fat_100g"),
      carbs: value(n, "carbohydrates_100g"),
      sugar: value(n, "sugars_100g"),
      fiber: value(n, "fiber_100g"),
      protein: value(n, "proteins_100g"),
      salt: value(n, "salt_100g")
    },
    ingredients: row.ingredients_text?.trim() || undefined,
    allergens: mapped(row.allergens_tags, ALLERGENS),
    traces: mapped(row.traces_tags, ALLERGENS)
  };
}

export function hasProductInfo(info: ProductInfo): boolean {
  return Boolean(info.genericName || info.nutriScore || info.labels.length || info.ingredients || info.allergens.length
    || info.traces.length || Object.values(info.nutrition).some((number) => number !== undefined));
}

// Zeilen der Nährwerttabelle; leere fallen weg.
export function nutritionRows(nutrition: Nutrition): Array<{ label: string; value: string; indent?: boolean }> {
  const grams = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  // Salz steht auf Packungen mit zwei Nachkommastellen („0,25 g“).
  const salt = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
  const rows: Array<[string, number | undefined, string, boolean?]> = [
    ["Energie", nutrition.energyKcal, "kcal"],
    ["Fett", nutrition.fat, "g"],
    ["davon gesättigte Fettsäuren", nutrition.saturatedFat, "g", true],
    ["Kohlenhydrate", nutrition.carbs, "g"],
    ["davon Zucker", nutrition.sugar, "g", true],
    ["Ballaststoffe", nutrition.fiber, "g"],
    ["Eiweiß", nutrition.protein, "g"],
    ["Salz", nutrition.salt, "g"]
  ];
  return rows.filter(([, number]) => number !== undefined).map(([label, number, unit, indent]) => ({
    label,
    value: `${unit === "kcal" ? Math.round(number as number) : (label === "Salz" ? salt : grams).format(number as number)}\u00a0${unit}`,
    indent
  }));
}

export async function loadProductInfo(gtin: string, signal: AbortSignal): Promise<ProductInfo | undefined> {
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("off_products")
    .select("gtin,nutriscore_grade,nutriments,labels_tags,allergens_tags,traces_tags,ingredients_text,generic_name")
    .eq("gtin", gtin)
    .abortSignal(signal)
    .maybeSingle();
  if (error || !data) return undefined;
  const info = productInfoFromRow(data as OffDetailsRow);
  return hasProductInfo(info) ? info : undefined;
}
