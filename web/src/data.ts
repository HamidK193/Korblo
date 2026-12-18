// Markenart wie in der Spalte `brand_type` (Preise und Katalogartikel).
export type BrandType = "manufacturer" | "private_label" | "unbranded" | "unknown";

export type PriceObservation = {
  id: string;
  retailer: string;
  storeLocation: string;
  locationSourceRef?: string;
  articleId?: string;
  productName?: string;
  brandName?: string;
  brandType?: BrandType;
  price: number;
  unitPrice?: number;
  unit?: string;
  observedAt: string;
  source: string;
  sourceDetail: string;
  confidence: number;
  offerType?: "regular" | "sale" | "app_discount";
  requiresApp?: boolean;
  appName?: string;
  couponActivationRequired?: boolean;
  personalized?: boolean;
  regularPrice?: number;
  validFrom?: string;
  validUntil?: string;
  discountDescription?: string;
  // Basics: Preis der beobachteten Packung, wenn `price` auf die Bezugsmenge umgerechnet ist (comparable_price).
  packagePrice?: number;
};

export type GroceryProduct = {
  id: string;
  sourceProductId?: string;
  name: string;
  brand?: string;
  reviewRequired?: boolean;
  // Markenart des Artikels (`brand_type`); „private_label“ = Eigenmarke (Filter „Eigenmarke“).
  brandType?: BrandType;
  // Siegel aus Open Food Facts (`labels_tags` aus public_catalog_articles), z. B. „en:organic“ (Filter „Bio“).
  labels?: string[];
  articleId?: string;
  gtin?: string;
  comparisonKey?: string;
  package?: { amount: string; unit: string; count: number; total: string; original: string };
  productType?: string;
  searchKind?: string | null;
  category: string;
  packageSize: string;
  symbolName: string;
  imageUrl?: string;
  // Packungsfoto (geprüft oder aus dem Katalog), KI-Bild aus dem Katalog (ohne sichtbares Kennzeichen, Hinweis auf „Datenquellen“)
  // bzw. Foto loser Ware; ohne Foto zeigt die Seite das Kategorie-Symbol.
  imageKind?: "verified_packshot" | "packshot" | "ai_packshot" | "produce";
  imageCredit?: ImageCredit;
  // true: Basics-Produkttyp; die Preise sind je Kette das günstigste passende Angebot (productName je Preis).
  basicType?: boolean;
  prices: PriceObservation[];
};

export type ProductCategory = {
  // Name wie in data/categories.json, zugleich Kategorie der Produkte
  id: string;
  label: string;
  // Kennung aus data/categories.json für Symbol und Pastellfarbe (wie in der App)
  slug: string;
  shortLabel: string;
};

// Hauptkategorien in Gang-Reihenfolge, Namen exakt wie in data/categories.json.
export const categories: ProductCategory[] = [
  { id: "Obst & Gemüse", label: "Obst & Gemüse", slug: "obst-gemuese", shortLabel: "Obst" },
  { id: "Brot & Backwaren", label: "Brot & Backwaren", slug: "brot-backwaren", shortLabel: "Brot" },
  { id: "Milch, Molkerei & Eier", label: "Milch, Molkerei & Eier", slug: "molkerei-eier", shortLabel: "Molkerei" },
  { id: "Käse", label: "Käse", slug: "kaese", shortLabel: "Käse" },
  { id: "Fleisch, Wurst & Fisch", label: "Fleisch, Wurst & Fisch", slug: "fleisch-fisch", shortLabel: "Fleisch" },
  { id: "Vegetarisch & vegan", label: "Vegetarisch & vegan", slug: "vegan", shortLabel: "Veggie" },
  { id: "Tiefkühl", label: "Tiefkühl", slug: "tiefkuehl", shortLabel: "Tiefkühl" },
  { id: "Fertiges & Feinkost", label: "Fertiges & Feinkost", slug: "fertiges-feinkost", shortLabel: "Feinkost" },
  { id: "Kochen & Backen", label: "Kochen & Backen", slug: "vorrat", shortLabel: "Kochen" },
  { id: "Frühstück", label: "Frühstück", slug: "fruehstueck", shortLabel: "Frühstück" },
  { id: "Süßes & Snacks", label: "Süßes & Snacks", slug: "suesses-snacks", shortLabel: "Süßes" },
  { id: "Getränke", label: "Getränke", slug: "getraenke", shortLabel: "Getränke" },
  { id: "Drogerie & Haushalt", label: "Drogerie & Haushalt", slug: "drogerie-haushalt", shortLabel: "Drogerie" },
  { id: "Baby", label: "Baby", slug: "baby", shortLabel: "Baby" },
  { id: "Tierfutter", label: "Tierfutter", slug: "tier", shortLabel: "Tierfutter" },
  { id: "Sonstiges", label: "Sonstiges", slug: "sonstiges", shortLabel: "Sonstiges" }
];

const pricedDemoProducts: GroceryProduct[] = [
  {
    id: "milk_15",
    name: "Milch 1,5%",
    category: "Milch, Molkerei & Eier",
    packageSize: "1 l",
    symbolName: "carton",
    prices: [
      demoPrice("milk_aldi_demo", "Aldi Süd", 0.99, 0.99, "l", 0),
      demoPrice("milk_lidl_app_demo", "Lidl", 0.89, 0.89, "l", 0, {
        appName: "Lidl Plus",
        regularPrice: 1.05,
        discountDescription: "App-Coupon vor dem Einkauf aktivieren",
        couponActivationRequired: true
      }),
      demoPrice("milk_lidl_demo", "Lidl", 1.05, 1.05, "l", 1),
      demoPrice("milk_rewe_demo", "Rewe", 1.19, 1.19, "l", 2)
    ]
  },
  {
    id: "butter_250",
    name: "Butter",
    category: "Milch, Molkerei & Eier",
    packageSize: "250 g",
    symbolName: "cube.box",
    prices: [
      demoPrice("butter_lidl_demo", "Lidl", 1.79, 7.16, "kg", 0),
      demoPrice("butter_kaufland_demo", "Kaufland", 1.89, 7.56, "kg", 1),
      demoPrice("butter_edeka_demo", "Edeka", 2.29, 9.16, "kg", 3)
    ]
  },
  {
    id: "pasta_500",
    name: "Nudeln",
    category: "Kochen & Backen",
    packageSize: "500 g",
    symbolName: "takeoutbag.and.cup.and.straw",
    prices: [
      demoPrice("pasta_aldi_demo", "Aldi Süd", 0.89, 1.78, "kg", 0),
      demoPrice("pasta_kaufland_demo", "Kaufland", 0.99, 1.98, "kg", 2),
      demoPrice("pasta_rewe_demo", "Rewe", 1.19, 2.38, "kg", 1)
    ]
  },
  {
    id: "bananas_1kg",
    name: "Bananen",
    category: "Obst & Gemüse",
    packageSize: "1 kg",
    symbolName: "leaf",
    prices: [
      demoPrice("bananas_lidl_demo", "Lidl", 1.39, 1.39, "kg", 1),
      demoPrice("bananas_edeka_app_demo", "Edeka", 1.29, 1.29, "kg", 0, {
        appName: "EDEKA App",
        regularPrice: 1.49,
        discountDescription: "Nur im teilnehmenden Lieblingsmarkt",
        personalized: true
      }),
      demoPrice("bananas_edeka_demo", "Edeka", 1.49, 1.49, "kg", 0),
      demoPrice("bananas_rewe_demo", "Rewe", 1.69, 1.69, "kg", 3)
    ]
  },
  {
    id: "eggs_10",
    name: "Eier",
    category: "Milch, Molkerei & Eier",
    packageSize: "10 Stück",
    symbolName: "badge",
    prices: [
      demoPrice("eggs_aldi_demo", "Aldi Süd", 2.19, undefined, undefined, 1),
      demoPrice("eggs_lidl_demo", "Lidl", 2.29, undefined, undefined, 0),
      demoPrice("eggs_edeka_demo", "Edeka", 2.59, undefined, undefined, 2)
    ]
  },
  {
    id: "coffee_500",
    name: "Kaffee",
    category: "Frühstück",
    packageSize: "500 g",
    symbolName: "cup.and.saucer",
    prices: [
      demoPrice("coffee_kaufland_demo", "Kaufland", 4.49, 8.98, "kg", 0),
      demoPrice("coffee_rewe_demo", "Rewe", 4.99, 9.98, "kg", 1),
      demoPrice("coffee_edeka_demo", "Edeka", 5.49, 10.98, "kg", 3)
    ]
  }
];

type ProductSeed = {
  id: string;
  name: string;
  category: string;
  package_size: string;
};

const pricedDemoProductsById = new Map(pricedDemoProducts.map((product) => [product.id, product]));

export const demoProducts: GroceryProduct[] = (seedProducts as ProductSeed[]).map((seed) => {
  const pricedDemo = pricedDemoProductsById.get(seed.id);
  return {
    ...pricedDemo,
    id: seed.id,
    sourceProductId: seed.id,
    name: cleanProductName(seed.name),
    category: seed.category,
    packageSize: seed.package_size,
    symbolName: symbolForCategory(seed.category),
    // Bilder nur aus der Datenbank (11.12.2026): Demo-Produkte zeigen die Schrift-Kachel.
    prices: pricedDemo?.prices ?? []
  };
});

function symbolForCategory(category: string) {
  switch (category) {
    case "Milch, Molkerei & Eier":
    case "Käse":
      return "carton";
    case "Obst & Gemüse":
      return "leaf";
    case "Getränke":
      return "cup.and.saucer";
    default:
      return "basket";
  }
}

function demoPrice(
  id: string,
  retailer: string,
  price: number,
  unitPrice?: number,
  unit?: string,
  daysAgo = 0,
  appDiscount?: {
    appName: string;
    regularPrice?: number;
    discountDescription?: string;
    couponActivationRequired?: boolean;
    personalized?: boolean;
  }
): PriceObservation {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(6, 0, 0, 0);

  return {
    id,
    retailer,
    storeLocation: "Baden-Württemberg",
    price,
    unitPrice,
    unit,
    observedAt: date.toISOString(),
    source: appDiscount ? "Demo-App-Rabatt" : "Demo-Daten",
    sourceDetail: appDiscount ? "MVP-Beispiel, kein aktuelles Live-Angebot" : "MVP-Beispiel",
    confidence: 0.4,
    offerType: appDiscount ? "app_discount" : "regular",
    requiresApp: Boolean(appDiscount),
    appName: appDiscount?.appName,
    couponActivationRequired: appDiscount?.couponActivationRequired,
    personalized: appDiscount?.personalized,
    regularPrice: appDiscount?.regularPrice,
    discountDescription: appDiscount?.discountDescription
  };
}
import seedProducts from "../../data/standard_products.json";
import { cleanProductName } from "./productCatalog";
import type { ImageCredit } from "./productImages";
