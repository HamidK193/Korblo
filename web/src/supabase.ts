import { createClient } from "@supabase/supabase-js";
import { demoProducts, type GroceryProduct, type PriceObservation } from "./data";
import { looseProducePhoto, openFoodFactsCredit } from "./productImages";
import { packshotImageFields, type PackshotFields } from "./packshot";
import { verifiedImageFor } from "./articleImages";
import { cleanProductName } from "./productCatalog";
import { resolveOfferIdentity, type BrandType, type OfferIdentity } from "./productIdentity";

export type ProductRow = {
  id: string;
  name: string;
  category: string;
  package_size: string;
};

export type PriceObservationRow = {
  id: string;
  product_id: string;
  product_name: string;
  brand_name?: string | null;
  brand_type?: BrandType | null;
  retailer_name: string;
  price: string | number;
  unit_price: string | number | null;
  unit: string | null;
  observed_at: string;
  source: string;
  source_url: string | null;
  confidence: string | number;
  offer_type?: "regular" | "sale" | "app_discount" | null;
  requires_app?: boolean | null;
  app_name?: string | null;
  coupon_activation_required?: boolean | null;
  is_personalized?: boolean | null;
  regular_price?: string | number | null;
  valid_from?: string | null;
  valid_until?: string | null;
  discount_description?: string | null;
  article_id?: string | null;
  article_name?: string | null;
  comparison_key?: string | null;
  article_review_status?: "verified" | "needs_review";
  product_type?: string;
  package?: GroceryProduct["package"] | null;
  location_label?: string | null;
  location_source_ref?: string | null;
  region?: string | null;
};

export type ProductLoadResult = {
  products: GroceryProduct[];
  source: "supabase" | "demo";
  message: string;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const enableLiveProductImageSearch = import.meta.env.VITE_ENABLE_OFF_IMAGE_SEARCH === "true";
const LIVE_PRODUCT_IMAGE_SEARCH_BUDGET = 4;
// Anmeldung nur per E-Mail-Code (siehe auth.ts). Die Sitzung liegt im Local Storage des Browsers;
// Links mit Tokens in der Adresse werden nicht ausgewertet (die Mails enthalten nur den Code).
export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
    // PKCE: Google/Apple leiten mit ?code= zurück; den Tausch übernimmt authService.completeRedirect.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" }
  })
  : null;
const publicPriceColumns = [
  "id", "product_id", "retailer_id", "store_id", "product_name", "brand_name", "brand_type", "retailer_name",
  "price", "currency", "unit_price", "unit", "observed_at", "valid_from", "valid_until",
  "offer_type", "requires_app", "app_name", "coupon_activation_required", "is_personalized",
  "regular_price", "discount_description", "source", "source_url", "source_license", "confidence", "created_at",
  "article_id", "article_name", "comparison_key", "article_review_status", "product_type", "package", "location_label", "location_source_ref", "region"
].join(",");

export async function loadProducts(): Promise<ProductLoadResult> {
  if (new URLSearchParams(window.location.search).get("demo") === "app-rabatte") {
    return {
      products: await enrichProductImages(demoProducts),
      source: "demo",
      message: "Demo-Modus mit klar gekennzeichneten App-Rabatt-Beispielen."
    };
  }

  if (!supabase) {
    return {
      products: await enrichProductImages(demoProducts),
      source: "demo",
      message: "Supabase Browser-Key fehlt. Demo-Daten aktiv."
    };
  }

  // Die Datenbank liefert höchstens 1000 Zeilen je Abfrage, der Katalog hat aber ~30.000
  // Produkte. Deshalb: erste Seite für das Stöbern plus gezielt alle Produkte mit Preis.
  const [{ data: firstPage, error: productError }, { data: priceRows, error: priceError }] = await Promise.all([
    supabase.from("products").select(PRODUCT_COLUMNS).order("name").limit(1_000),
    loadPriceRows()
  ]);

  if (productError || !firstPage?.length) {
    return {
      products: await enrichProductImages(demoProducts),
      source: "demo",
      message: productError?.message ?? "Keine Produkte in Supabase gefunden. Demo-Daten aktiv."
    };
  }

  const productRows = await withPricedProducts(firstPage as ProductRow[], priceError ? [] : priceRows ?? []);

  const products = await enrichProductImages(mapProducts(productRows, priceError ? [] : priceRows ?? []));

  return {
    products,
    source: "supabase",
    message: priceError ? "Preisbeobachtungen konnten nicht geladen werden. Bitte später erneut versuchen." : priceRows?.length
      ? "Produkte und Preisbeobachtungen aus Supabase geladen."
      : "Produkte aus Supabase geladen. Noch keine echten Preisbeobachtungen gefunden."
  };
}

const PRODUCT_COLUMNS = "id,name,category,package_size";

// Ergänzt die erste Produktseite um alle Produkte, für die es Preisbeobachtungen gibt.
export async function withPricedProducts(
  firstPage: ProductRow[],
  priceRows: Pick<PriceObservationRow, "product_id">[],
  fetchByIds: (ids: string[]) => Promise<ProductRow[]> = fetchProductsByIds
): Promise<ProductRow[]> {
  const known = new Set(firstPage.map((row) => row.id));
  const missing = [...new Set(priceRows.map((row) => row.product_id))].filter((id) => id && !known.has(id));
  if (!missing.length) return firstPage;
  const extra: ProductRow[] = [];
  for (let start = 0; start < missing.length; start += 150) {
    extra.push(...await fetchByIds(missing.slice(start, start + 150)));
  }
  return [...firstPage, ...extra.filter((row) => !known.has(row.id))];
}

async function fetchProductsByIds(ids: string[]): Promise<ProductRow[]> {
  if (!supabase || !ids.length) return [];
  const { data, error } = await supabase.from("products").select(PRODUCT_COLUMNS).in("id", ids);
  return error ? [] : (data ?? []) as ProductRow[];
}

async function loadPriceRows() {
  if (!supabase) return { data: [] as PriceObservationRow[], error: undefined };

  return loadPricePages("current_price_observations", publicPriceColumns);
}

async function loadPricePages(relation: string, columns: string) {
  if (!supabase) return { data: [] as PriceObservationRow[], error: undefined };

  const pageSize = 1_000;
  const rows: PriceObservationRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(relation)
      .select(columns)
      .order("observed_at", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1);

    if (error) return { data: rows, error };
    const page = (data ?? []) as unknown as PriceObservationRow[];
    rows.push(...page);
    if (page.length < pageSize) return { data: rows, error: undefined };
  }
}

export function mapProducts(productRows: ProductRow[], priceRows: PriceObservationRow[]): GroceryProduct[] {
  const pricesByProduct = priceRows.reduce((groups, price) => {
    const rows = groups.get(price.product_id) ?? [];
    rows.push(price);
    groups.set(price.product_id, rows);
    return groups;
  }, new Map<string, PriceObservationRow[]>());

  const mapped = productRows.flatMap((product) => {
    const matchingRows = pricesByProduct.get(product.id) ?? [];
    if (!matchingRows.length) {
      return [mapBaseProduct(product, [])];
    }

    const variantGroups = groupOfferVariants(product, matchingRows);
    const baseGroup = variantGroups.find((group) => group.identity.isBaseProduct);
    const baseProduct = mapBaseProduct(product, (baseGroup?.rows ?? []).map(mapPriceObservation));
    const variants = variantGroups.filter((group) => !group.identity.isBaseProduct).map(({ key, rows, identity }) => {
      const displayName = identity.displayName;
      const packageSize = identity.packageSize;
      const classification = classifyOfferVariant(displayName, product, rows[0].article_review_status === "verified");

      return {
        ...mapBaseProduct(product, rows.map(mapPriceObservation)),
        id: rows[0].article_id ? key : buildVariantProductId(product.id, key, false),
        articleId: rows[0].article_id ?? undefined,
        comparisonKey: rows[0].comparison_key ?? undefined,
        package: rows[0].package ?? undefined,
        sourceProductId: product.id,
        name: displayName,
        brand: identity.isGeneric ? undefined : identity.brand,
        brandType: explicitBrandType(rows),
        reviewRequired: identity.reviewRequired,
        productType: classification.productType,
        category: classification.category,
        packageSize,
        symbolName: symbolForCategory(classification.category)
      };
    });
    return [baseProduct, ...variants];
  });
  // The same verified manufacturer article has one global ID even when old
  // source slots differ. Its price observations retain their individual stores.
  const global = new Map<string, GroceryProduct>();
  for (const product of mapped) {
    const existing = global.get(product.id);
    if (existing) existing.prices.push(...product.prices.filter(price => !existing.prices.some(item => item.id === price.id)));
    else global.set(product.id, product);
  }
  return [...global.values()];
}

// Markenart eines Artikels aus der Spalte `brand_type` seiner Preise, ohne Raten am Namen: Der Filter
// „Eigenmarke“ folgt der Spalte wie in den Apps (docs/SUCHE.md). Widersprechen sich die Preise, bleibt sie offen.
export function explicitBrandType(rows: Pick<PriceObservationRow, "brand_type">[]): BrandType | undefined {
  const known = new Set(rows.flatMap((row) => row.brand_type && row.brand_type !== "unknown" ? [row.brand_type] : []));
  return known.size === 1 ? [...known][0] : undefined;
}

export function mapBaseProduct(product: ProductRow, prices: PriceObservation[]): GroceryProduct {
  const displayName = cleanProductName(product.name);
  return {
    id: product.id,
    sourceProductId: product.id,
    name: displayName,
    productType: productTypeForProduct(product.id, product.category, displayName),
    category: product.category,
    packageSize: product.package_size,
    symbolName: symbolForCategory(product.category),
    prices
  };
}

function mapPriceObservation(row: PriceObservationRow): PriceObservation {
  const requiresApp = row.requires_app ?? row.offer_type === "app_discount";
  return {
    id: row.id,
    retailer: row.retailer_name,
    storeLocation: row.location_label ?? row.region ?? "Standort nicht belegt",
    locationSourceRef: row.location_source_ref ? `${row.source}:${row.location_source_ref}` : undefined,
    articleId: row.article_id ?? undefined,
    productName: row.product_name ? cleanProductName(row.product_name) : undefined,
    brandName: row.brand_name ?? undefined,
    brandType: row.brand_type ?? undefined,
    price: Number(row.price),
    unitPrice: row.unit_price === null ? undefined : Number(row.unit_price),
    unit: row.unit ?? undefined,
    observedAt: row.observed_at,
    source: row.source,
    sourceDetail: row.source_url ?? row.source,
    confidence: Number(row.confidence),
    offerType: row.offer_type ?? (requiresApp ? "app_discount" : "regular"),
    requiresApp,
    appName: row.app_name ?? undefined,
    couponActivationRequired: row.coupon_activation_required ?? undefined,
    personalized: row.is_personalized ?? undefined,
    regularPrice: row.regular_price === null || row.regular_price === undefined ? undefined : Number(row.regular_price),
    validFrom: row.valid_from ?? undefined,
    validUntil: row.valid_until ?? undefined,
    discountDescription: row.discount_description ?? undefined
  };
}

type OfferVariantGroup = {
  key: string;
  identity: OfferIdentity;
  rows: PriceObservationRow[];
};

function groupOfferVariants(product: ProductRow, rows: PriceObservationRow[]) {
  const groups = new Map<string, OfferVariantGroup>();
  rows.forEach((row) => {
    const observedName = cleanProductName(row.article_name ?? row.product_name, product.name);
    const identity = resolveOfferIdentity({
      baseProductId: product.id,
      baseName: cleanProductName(product.name),
      basePackageSize: product.package_size,
      observedName,
      observedPackageSize: row.package?.original ?? detectPackageSize(row.product_name),
      explicitBrandName: row.brand_name,
      explicitBrandType: row.brand_type,
      observationId: row.id,
      articleId: row.article_id,
      comparisonKey: row.comparison_key,
      articleVerified: row.article_review_status === "verified"
    });
    const existing = groups.get(identity.key);
    if (existing) existing.rows.push(row);
    else groups.set(identity.key, { key: identity.key, identity, rows: [row] });
  });

  return Array.from(groups.values()).sort((left, right) => {
    if (left.identity.isBaseProduct !== right.identity.isBaseProduct) {
      return left.identity.isBaseProduct ? -1 : 1;
    }
    const leftBest = Math.min(...left.rows.map((row) => Number(row.price)));
    const rightBest = Math.min(...right.rows.map((row) => Number(row.price)));
    return leftBest - rightBest;
  });
}

const FRESH_PRODUCE = "Obst & Gemüse";

type OfferClassification = {
  category: string;
  productType: string;
  imageSeedId: string;
};

// Verfeinert die Produktart eines Angebots. Die Kategorie kommt aus der Datenbank
// (backend/jobs/category_taxonomy.py mit Open-Food-Facts-Tags) und ist verlässlicher als ein
// Stichwort im Namen: „albi Banane 1 l“ ist Saft, „Wolf Paprika Lyoner“ Wurst.
function classifyOfferVariant(name: string, product: ProductRow, verified: boolean): OfferClassification {
  const key = normalizeProductKey(name);
  const baseType = productTypeForProduct(product.id, product.category, product.name);
  const baseClassification = {
    category: product.category,
    productType: baseType,
    imageSeedId: product.id
  };

  const rules: Array<{ category: string; productType: string; imageSeedId: string; patterns: string[] }> = [
    { category: "Getränke", productType: "Saft & Schorle", imageSeedId: "orange_juice_1l", patterns: ["direktsaft", "saft", "schorle", "nektar", "smoothie", "milder apfel", "apfel direkt"] },
    { category: "Getränke", productType: "Wasser", imageSeedId: "water_15l", patterns: ["wasser", "mineralwasser", "quelle", "quell"] },
    { category: "Getränke", productType: "Cola", imageSeedId: "cola_125l", patterns: ["cola", "pepsi", "fanta", "sprite"] },
    { category: "Baby", productType: "Babybrei", imageSeedId: "baby_food_190", patterns: ["hipp", "baby", "babykeks", "fruchtbrei", "fruchtpuree", "fruchtpüree", "gläschen", "glaeschen", "wiffkids", "quetschie"] },
    { category: "Fleisch, Wurst & Fisch", productType: "Wurst", imageSeedId: "sausages_400", patterns: ["rugenwalder", "rügenwalder", "wurst", "gutsleberwurst", "leberwurst", "salami", "schinken", "mortadella", "aufschnitt"] },
    { category: "Süßes & Snacks", productType: "Fruchtgummi", imageSeedId: "gummy_bears_200", patterns: ["trolli", "haribo", "katjes", "fruchtgummi", "gummibarchen", "gummibärchen", "apfel garten", "süßigkeiten"] },
    { category: "Süßes & Snacks", productType: "Schokolade", imageSeedId: "chocolate_100", patterns: ["milka", "schokolade", "milchschokolade", "schoko", "choco", "after eight", "crossies", "kinder joy"] },
    { category: "Süßes & Snacks", productType: "Chips", imageSeedId: "chips_175", patterns: ["chips", "pringles", "nacho", "tortilla", "lays", "lay s"] },
    { category: "Süßes & Snacks", productType: "Kekse & Gebäck", imageSeedId: "cookies_200", patterns: ["keks", "kekse", "cookie", "cookies", "leibniz"] },
    { category: "Süßes & Snacks", productType: "Nüsse", imageSeedId: "nuts_200", patterns: ["nuss", "nüsse", "nusse", "studentenfutter", "mandel", "cashew", "pistazien"] },
    { category: "Tiefkühl", productType: "Desserts", imageSeedId: "icecream_500", patterns: ["eis", "ice cream", "churros", "cheesecake"] },
    { category: "Brot & Backwaren", productType: "Kuchen", imageSeedId: "toast_500", patterns: ["rührkuchen", "ruehrkuchen", "kuchen"] },
    { category: "Milch, Molkerei & Eier", productType: "Joghurt", imageSeedId: "yogurt_500", patterns: ["joghurt", "yogurt"] },
    { category: "Käse", productType: "Käse", imageSeedId: "cheese_slices_400", patterns: ["käse", "kaese", "gouda", "emmentaler", "mozzarella"] },
    { category: "Milch, Molkerei & Eier", productType: "Milch", imageSeedId: "milk_15", patterns: ["milch", "h milch", "vollmilch"] },
    { category: "Obst & Gemüse", productType: "Äpfel", imageSeedId: "apples_1kg", patterns: ["tafelapfel", "tafeläpfel", "apfel lose", "apfel rot", "rote apfel", "pink lady", "kanzi", "cosmic crisp", "gala", "elstar", "braeburn", "jonagold"] },
    { category: "Obst & Gemüse", productType: "Granatäpfel", imageSeedId: "apples_1kg", patterns: ["granatapfel"] },
    { category: "Obst & Gemüse", productType: "Bananen", imageSeedId: "bananas_1kg", patterns: ["banane", "bananen"] },
    { category: "Obst & Gemüse", productType: "Birnen", imageSeedId: "pears_1kg", patterns: ["birne", "birnen", "conference"] },
    { category: "Obst & Gemüse", productType: "Zitronen", imageSeedId: "lemons_500", patterns: ["zitrone", "zitronen"] },
    { category: "Obst & Gemüse", productType: "Erdbeeren", imageSeedId: "strawberries_500", patterns: ["erdbeere", "erdbeeren"] },
    { category: "Obst & Gemüse", productType: "Orangen", imageSeedId: "oranges_1kg", patterns: ["orange", "orangen"] },
    { category: "Obst & Gemüse", productType: "Trauben", imageSeedId: "grapes_500", patterns: ["traube", "trauben", "weintrauben"] },
    { category: "Obst & Gemüse", productType: "Tomaten", imageSeedId: "tomatoes_500", patterns: ["tomate", "tomaten", "rispentomaten"] },
    { category: "Obst & Gemüse", productType: "Gurken", imageSeedId: "cucumber_each", patterns: ["gurke", "gurken", "salatgurke"] },
    { category: "Obst & Gemüse", productType: "Paprika", imageSeedId: "bell_peppers_500", patterns: ["paprika"] },
    { category: "Obst & Gemüse", productType: "Karotten", imageSeedId: "carrots_1kg", patterns: ["karotte", "karotten", "möhre", "moehre", "möhren", "moehren"] },
    { category: "Obst & Gemüse", productType: "Kartoffeln", imageSeedId: "potatoes_25kg", patterns: ["kartoffel", "kartoffeln"] }
  ];

  const matches = (rule: (typeof rules)[number]) =>
    rule.patterns.some((pattern) => ` ${key} `.includes(` ${normalizeProductKey(pattern)} `));
  // Geprüfte Artikel und eigene GTIN-Produkte behalten ihre Kategorie; nur die Produktart wird genauer.
  if (verified || product.id.startsWith("gtin_")) {
    return rules.find((rule) => rule.category === product.category && matches(rule)) ?? baseClassification;
  }
  // Ungeprüfte Altzuordnungen dürfen ihren Platz verlassen (Schoko-Bananen sind kein Obst),
  // aber nie in frisches Obst & Gemüse wandern: Dort landet nur, was schon dort eingeordnet ist.
  const matchedRule = rules.find((rule) =>
    matches(rule) && (rule.category !== FRESH_PRODUCE || product.category === FRESH_PRODUCE));
  return matchedRule ?? baseClassification;
}

function detectPackageSize(value: string | null | undefined) {
  const match = value?.match(/\b(?:\d+\s*[x×]\s*)?\d+(?:[,.]\d+)?\s?(?:kg|g|ml|l|Liter|Rollen|Stück|WL|Beutel|Packung)\b/i);
  return match?.[0]?.replace(/\s+/, " ");
}

function productTypeForProduct(id: string, category: string, name: string) {
  const typeOverrides: Record<string, string> = {
    milk_15: "Milch",
    butter_250: "Butter",
    margarine_500: "Margarine",
    eggs_10: "Eier",
    yogurt_500: "Joghurt",
    cheese_slices_400: "Käse",
    cheese_block_400: "Käse",
    cream_cheese_200: "Frischkäse",
    quark_500: "Quark",
    cream_200: "Sahne",
    mozzarella_125: "Mozzarella",
    bananas_1kg: "Bananen",
    apples_1kg: "Äpfel",
    oranges_1kg: "Orangen",
    strawberries_500: "Erdbeeren",
    grapes_500: "Trauben",
    pears_1kg: "Birnen",
    lemons_500: "Zitronen",
    tomatoes_500: "Tomaten",
    cucumber_each: "Gurken",
    carrots_1kg: "Karotten",
    potatoes_25kg: "Kartoffeln",
    onions_1kg: "Zwiebeln",
    bell_peppers_500: "Paprika",
    salad_each: "Salat",
    broccoli_500: "Brokkoli",
    pasta_500: "Nudeln",
    rice_1kg: "Reis",
    oats_500: "Haferflocken",
    lentils_500: "Linsen",
    canned_tomatoes_400: "Dosentomaten",
    tuna_195: "Thunfisch",
    flour_1kg: "Mehl",
    sugar_1kg: "Zucker",
    oil_1l: "Öl",
    baking_powder: "Backpulver",
    cocoa_250: "Kakao",
    yeast: "Hefe",
    coffee_500: "Kaffee",
    coffee_beans_1kg: "Kaffee",
    water_15l: "Wasser",
    water_sparkling_15l: "Wasser",
    orange_juice_1l: "Saft",
    apple_juice_1l: "Saft",
    cola_125l: "Cola",
    cola_zero_125l: "Cola",
    tea_20: "Tee",
    beer_05: "Bier",
    chocolate_100: "Schokolade",
    gummy_bears_200: "Gummibärchen",
    cookies_200: "Kekse",
    chips_175: "Chips",
    nuts_200: "Nüsse",
    frozen_pizza_each: "Pizza",
    fries_750: "Pommes",
    icecream_500: "Eis",
    frozen_vegetables_750: "TK-Gemüse",
    fish_sticks_450: "Fischstäbchen",
    toast_500: "Toast",
    bread_rolls_6: "Brötchen",
    wholegrain_bread_500: "Brot",
    muesli_500: "Müsli",
    cornflakes_500: "Cornflakes",
    jam_450: "Marmelade",
    honey_500: "Honig",
    ketchup_500: "Ketchup",
    mayonnaise_500: "Mayonnaise",
    mustard_250: "Senf",
    chicken_breast_400: "Hähnchen",
    minced_meat_500: "Hackfleisch",
    salami_200: "Salami",
    ham_200: "Schinken",
    sausages_400: "Würstchen",
    toilet_paper_10: "Toilettenpapier",
    detergent_20: "Waschmittel",
    dish_soap_500: "Spülmittel",
    dishwasher_tabs_40: "Spülmaschinentabs",
    kitchen_towels_4: "Küchenrollen",
    toothpaste_75: "Zahnpasta",
    shower_gel_250: "Duschgel",
    shampoo_300: "Shampoo",
    diapers_4: "Windeln",
    baby_food_190: "Babybrei",
    wet_wipes_80: "Feuchttücher",
    cat_food_400: "Katzenfutter",
    dog_food_1kg: "Hundefutter",
    cat_litter_10l: "Katzenstreu"
  };
  return typeOverrides[id] ?? categoryTypeFallback(category, name);
}

function categoryTypeFallback(category: string, name: string) {
  if (category === "Süßes & Snacks") return "Snacks";
  // Obst und Gemüse teilen sich einen Gang; "Gemüse" wäre für unbekanntes Obst falsch.
  if (category === "Obst & Gemüse") return "Obst & Gemüse";
  // Das erste Wort des Namens ist meist die Marke („5,0“, „Barilla“) und taugt nicht als Produktart.
  return category;
}

function normalizeProductKey(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function shortHash(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

export function buildVariantProductId(productId: string, variantKey: string, isBaseProductName: boolean) {
  return isBaseProductName ? productId : `${productId}__${shortHash(variantKey)}`;
}

function symbolForCategory(category: string) {
  switch (normalizeProductKey(category)) {
    case "milch molkerei eier":
    case "kase":
      return "carton";
    case "obst gemuse":
      return "leaf";
    case "getranke":
      return "cup.and.saucer";
    default:
      return "basket";
  }
}

// Bildwahl wie in der App: Packungsfoto des Artikels, sonst Foto loser Ware, sonst kein Bild
// (die Seite zeigt dann das Kategorie-Symbol). Keine Symbolfotos fremder Produkte.
async function enrichProductImages(products: GroceryProduct[]) {
  const cache = readProductImageCache();
  const nextCache = { ...cache };
  let remainingLiveSearches = LIVE_PRODUCT_IMAGE_SEARCH_BUDGET;
  const articles = await loadCatalogArticleFields(products
    .filter((product) => product.articleId && !product.reviewRequired)
    .map((product) => product.articleId!));

  const enriched = await Promise.all(
    products.map(async (original): Promise<GroceryProduct> => {
      const article = original.articleId ? articles.get(original.articleId) : undefined;
      const product = article ? withCatalogFacts(original, article) : original;
      const withoutImage = { ...product, imageUrl: undefined, imageKind: undefined, imageCredit: undefined };
      const verifiedImage = verifiedImageFor(product);
      if (verifiedImage) {
        return { ...product, imageUrl: verifiedImage.local_url, imageKind: "verified_packshot", imageCredit: verifiedImage };
      }
      const catalogImage = article?.image;
      if (catalogImage) return { ...product, ...catalogImage };

      const producePhoto = looseProducePhoto(product);
      if (producePhoto) return { ...withoutImage, imageUrl: producePhoto, imageKind: "produce" };
      // Ein Katalogartikel ohne eigenes Packungsfoto bekommt kein fremdes Bild.
      if (product.articleId) return withoutImage;

      const exactImage = withOpenFoodFactsCredit(directProductImageFor(product));
      if (exactImage) return { ...product, ...exactImage };

      const cacheKey = `${product.id}|${product.name}|${product.packageSize}`;
      const cachedImage = withOpenFoodFactsCredit(cache[cacheKey]);
      if (cachedImage) return { ...product, ...cachedImage };

      if (!enableLiveProductImageSearch || remainingLiveSearches <= 0 || !shouldFetchOpenFoodFactsImage(product)) {
        return withoutImage;
      }
      remainingLiveSearches -= 1;
      const liveImage = withOpenFoodFactsCredit(await fetchOpenFoodFactsImage(product));
      if (!liveImage) return withoutImage;
      nextCache[cacheKey] = liveImage.imageUrl;
      return { ...product, ...liveImage };
    })
  );

  writeProductImageCache(nextCache);
  return enriched;
}

// Nur Open-Food-Facts-Fotos mit ableitbarem Urheber und Lizenz werden gezeigt.
function withOpenFoodFactsCredit(url: string | undefined) {
  const credit = url ? openFoodFactsCredit(url) : undefined;
  return url && credit ? { imageUrl: url, imageKind: "packshot" as const, imageCredit: credit } : undefined;
}

export type CatalogArticleFactsRow = PackshotFields & {
  article_id: string;
  labels_tags?: string[] | null;
  brand_type?: BrandType | null;
};

export type CatalogArticleFacts = {
  image?: Pick<GroceryProduct, "imageUrl" | "imageKind" | "imageCredit">;
  labels: string[];
  brandType?: BrandType;
};

const PACKSHOT_CHUNK = 150;
const CATALOG_ARTICLE_COLUMNS = "article_id,image_url,image_thumb_url,image_source_url,image_license,image_attribution,image_ai,labels_tags,brand_type";

export function catalogArticleFacts(row: CatalogArticleFactsRow): CatalogArticleFacts {
  return {
    image: packshotImageFields(row) ?? undefined,
    labels: Array.isArray(row.labels_tags) ? row.labels_tags.filter((tag): tag is string => typeof tag === "string") : [],
    brandType: row.brand_type && row.brand_type !== "unknown" ? row.brand_type : undefined
  };
}

// Siegel und Markenart aus dem Katalog: Die Siegel gelten für den Filter „Bio“; die Markenart des Artikels
// zählt, wenn die Preise keine eindeutige nennen.
export function withCatalogFacts(product: GroceryProduct, facts: CatalogArticleFacts): GroceryProduct {
  return { ...product, labels: facts.labels, brandType: product.brandType ?? facts.brandType };
}

// Packungsfotos, Siegel und Markenart der Katalogartikel in einer Abfrage je 150 Artikel (wie die App über
// public_catalog_articles). Fehler ergeben still eine leere Liste; die Karten zeigen dann das Kategorie-Symbol.
async function loadCatalogArticleFields(articleIds: string[]) {
  const articles = new Map<string, CatalogArticleFacts>();
  const client = supabase;
  const ids = Array.from(new Set(articleIds));
  if (!client || !ids.length) return articles;
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += PACKSHOT_CHUNK) chunks.push(ids.slice(index, index + PACKSHOT_CHUNK));
  await Promise.all(chunks.map(async (chunk) => {
    try {
      const { data, error } = await client
        .from("public_catalog_articles")
        .select(CATALOG_ARTICLE_COLUMNS)
        .in("article_id", chunk);
      if (error) return;
      for (const row of (data ?? []) as unknown as CatalogArticleFactsRow[]) {
        articles.set(row.article_id, catalogArticleFacts(row));
      }
    } catch {
      // Ohne Katalogdaten bleibt die Seite benutzbar.
    }
  }));
  return articles;
}

function shouldFetchOpenFoodFactsImage(product: GroceryProduct) {
  return normalizeProductKey(product.category) !== "obst gemuse";
}

// Geprüfte Open-Food-Facts-Packungsfotos für Produkte ohne Katalogartikel.
function directProductImageFor(product: GroceryProduct) {
  const key = normalizeProductKey(`${product.brand ?? ""} ${product.name} ${product.packageSize ?? ""}`);
  const directImages: Array<{ patterns: string[]; imageUrl: string }> = [
    {
      patterns: ["pringles hot spicy", "pringles hot and spicy"],
      imageUrl: "https://images.openfoodfacts.org/images/products/505/399/013/9545/front_en.98.400.jpg"
    },
    {
      patterns: ["kolln blutenzarte", "kolln haferflocken", "koln blutenzarte"],
      imageUrl: "https://images.openfoodfacts.org/images/products/400/054/000/0108/front_de.273.400.jpg"
    }
  ];

  return directImages.find((item) =>
    item.patterns.some((pattern) => key.includes(normalizeProductKey(pattern)))
  )?.imageUrl;
}

function readProductImageCache() {
  try {
    const raw = window.localStorage.getItem("preisfuchs-product-images-v5");
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeProductImageCache(cache: Record<string, string>) {
  try {
    window.localStorage.setItem("preisfuchs-product-images-v5", JSON.stringify(cache));
  } catch {
    // Browser storage may be disabled; product cards still use fallback images.
  }
}

type OpenFoodFactsProduct = {
  product_name?: string;
  brands?: string;
  generic_name?: string;
  quantity?: string;
  image_front_url?: string;
  image_url?: string;
  image_small_url?: string;
  countries_tags?: string[];
};

async function fetchOpenFoodFactsImage(product: GroceryProduct) {
  const candidates: OpenFoodFactsProduct[] = [];

  for (const searchTerms of imageSearchCandidates(product)) {
    const params = new URLSearchParams({
      search_terms: searchTerms,
      search_simple: "1",
      action: "process",
      json: "1",
      page_size: "12",
      fields: "code,product_name,brands,generic_name,quantity,countries_tags,image_front_url,image_url,image_small_url"
    });

    try {
      const response = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params.toString()}`, {
        headers: { Accept: "application/json" }
      });
      if (!response.ok) continue;

      const payload = (await response.json()) as { products?: OpenFoodFactsProduct[] };
      candidates.push(...(payload.products ?? []));
    } catch {
      continue;
    }
  }

  return pickBestProductImage(product, candidates);
}

function imageSearchCandidates(product: GroceryProduct) {
  const overrides: Record<string, string> = {
    milk_15: "Milch 1,5 Deutschland",
    pasta_500: "Spaghetti Deutschland",
    gummy_bears_200: "Haribo Goldbären",
    frozen_pizza_each: "Tiefkühlpizza Deutschland",
    cola_125l: "Cola 1,25 Deutschland",
    orange_juice_1l: "Orangensaft Deutschland",
    water_15l: "Mineralwasser Deutschland",
    coffee_500: "Kaffee gemahlen Deutschland",
    chocolate_100: "Schokolade Vollmilch Deutschland",
    chips_175: "Chips Deutschland",
    detergent_20: "Waschmittel Deutschland",
    diapers_4: "Windeln Deutschland",
    cat_food_400: "Katzenfutter Deutschland",
    dog_food_1kg: "Hundefutter Deutschland"
  };

  const terms = [
    `${product.brand ?? ""} ${product.name} ${product.packageSize}`.trim(),
    `${product.name} ${product.packageSize}`,
    `${product.brand ?? ""} ${product.productType ?? ""}`.trim(),
    overrides[product.sourceProductId ?? product.id],
    product.name
  ].filter((term): term is string => Boolean(term));

  return Array.from(new Set(terms.map((term) => term.replace(/\s+/g, " ").trim()))).slice(0, 4);
}

function pickBestProductImage(product: GroceryProduct, candidates: OpenFoodFactsProduct[]) {
  const scored = candidates
    .map((candidate) => ({
      imageUrl: candidate.image_front_url ?? candidate.image_url ?? candidate.image_small_url,
      score: scoreProductImageCandidate(product, candidate)
    }))
    .filter((candidate): candidate is { imageUrl: string; score: number } => Boolean(candidate.imageUrl))
    .sort((left, right) => right.score - left.score);

  const best = scored[0];
  return best && best.score >= imageMatchThreshold(product) ? best.imageUrl : undefined;
}

function scoreProductImageCandidate(product: GroceryProduct, candidate: OpenFoodFactsProduct) {
  const targetTokens = productImageTokens(`${product.brand ?? ""} ${product.name} ${product.productType ?? ""}`);
  const candidateText = normalizeProductKey([
    candidate.brands,
    candidate.product_name,
    candidate.generic_name,
    candidate.quantity
  ].filter(Boolean).join(" "));
  if (!candidateText) return 0;

  const matchingTokens = targetTokens.filter((token) => candidateText.includes(token));
  const brandScore = product.brand && candidateText.includes(normalizeProductKey(product.brand)) ? 2.6 : 0;
  const typeScore = product.productType && candidateText.includes(normalizeProductKey(product.productType)) ? 0.9 : 0;
  const countryScore = candidate.countries_tags?.includes("en:germany") ? 0.4 : 0;
  const packageScore = product.packageSize && candidateText.includes(normalizeProductKey(product.packageSize)) ? 0.4 : 0;

  return brandScore + typeScore + countryScore + packageScore + matchingTokens.length;
}

function imageMatchThreshold(product: GroceryProduct) {
  return product.brand ? 3.1 : 2.4;
}

function productImageTokens(value: string) {
  const stopWords = new Set([
    "und",
    "oder",
    "mit",
    "der",
    "die",
    "das",
    "ein",
    "eine",
    "bio",
    "premium",
    "regional",
    "dtsch",
    "ital",
    "deutschland",
    "versch",
    "sorten",
    "artikel"
  ]);
  return normalizeProductKey(value)
    .split(" ")
    .filter((token) => token.length > 2 && !stopWords.has(token));
}
