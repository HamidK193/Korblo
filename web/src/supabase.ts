import { PostgrestClient } from "@supabase/postgrest-js";
import { demoProducts, type GroceryProduct, type PriceObservation } from "./data";
import { packshotImageFields, type PackshotFields } from "./packshot";
import { retryOnTimeout } from "./retry";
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
// Öffentliche Daten (Preise, Katalog, Basics, Filialen) nur über PostgREST mit dem öffentlichen Schlüssel:
// Die Freigaben gelten für Gäste und Angemeldete gleich (RLS „to anon, authenticated“). Der volle Client
// mit Anmeldung kommt aus supabaseClient.ts und wird nachgeladen (Start-Paket klein halten).
export const supabase = supabaseUrl && supabaseAnonKey
  ? new PostgrestClient(`${supabaseUrl}/rest/v1`, {
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` }
  })
  : null;
const publicPriceColumns = [
  "id", "product_id", "retailer_id", "store_id", "product_name", "brand_name", "brand_type", "retailer_name",
  "price", "currency", "unit_price", "unit", "observed_at", "valid_from", "valid_until",
  "offer_type", "requires_app", "app_name", "coupon_activation_required", "is_personalized",
  "regular_price", "discount_description", "source", "source_url", "source_license", "confidence", "created_at",
  "article_id", "article_name", "comparison_key", "article_review_status", "product_type", "package", "location_label", "location_source_ref", "region"
].join(",");

export async function loadCatalogProductPrices(products: GroceryProduct[], signal: AbortSignal) {
  const client = supabase;
  if (!client || !products.length) return products;
  const ids = products.flatMap((product) => product.articleId ? [product.articleId] : []);
  const rowsByArticle = new Map<string, PriceObservationRow[]>();
  const size = 1000;
  let from = 0;
  while (ids.length) {
    const { data, error } = await retryOnTimeout(() => client.from("current_price_observations")
      .select(publicPriceColumns).in("article_id", ids).order("id").range(from, from + size - 1).abortSignal(signal), signal);
    if (error) throw error;
    const rows = (data ?? []) as unknown as PriceObservationRow[];
    for (const row of rows) {
      if (!row.article_id) continue;
      const peers = rowsByArticle.get(row.article_id) ?? [];
      peers.push(row);
      rowsByArticle.set(row.article_id, peers);
    }
    if (rows.length < size) break;
    from += size;
  }
  const facts = await loadCatalogArticleFields(ids, signal);
  return products.map((product) => {
    const rows = rowsByArticle.get(product.articleId ?? "") ?? [];
    const detail = { ...product, prices: rows.map(mapPriceObservation), brandType: explicitBrandType(rows) };
    const article = facts.get(product.articleId ?? "");
    return article ? withCatalogFacts({ ...detail, ...article.image }, article) : detail;
  });
}

// onPartial: Sobald die erste Preisseite (die 1000 neuesten Preise) da ist, gibt es schon ein Ergebnis, damit
// Start zeichnen kann; die weiteren Seiten laden dahinter (Messung 14.12.2026: LCP 17 s bei langsamem 4G).
export async function loadProducts(onPartial?: (result: ProductLoadResult) => void, signal = new AbortController().signal): Promise<ProductLoadResult> {
  if (new URLSearchParams(window.location.search).get("demo") === "app-rabatte") {
    return {
      products: await enrichProductImages(demoProducts, signal),
      source: "demo",
      message: "Demo-Modus mit klar gekennzeichneten App-Rabatt-Beispielen."
    };
  }

  if (!supabase) {
    return {
      products: await enrichProductImages(demoProducts, signal),
      source: "demo",
      message: "Supabase Browser-Key fehlt. Demo-Daten aktiv."
    };
  }

  // Die Datenbank liefert höchstens 1000 Zeilen je Abfrage, der Katalog hat aber ~30.000
  // Produkte. Deshalb: erste Seite für das Stöbern plus gezielt alle Produkte mit Preis.
  const client = supabase;
  const productPage = retryOnTimeout(() => client.from("products").select(PRODUCT_COLUMNS).order("name").limit(1_000).abortSignal(signal), signal);
  const fetchByIds = (ids: string[]) => fetchProductsByIds(ids, signal);
  let finished = false;
  const [{ data: firstPage, error: productError }, { data: priceRows, error: priceError }] = await Promise.all([
    productPage,
    loadPriceRows(onPartial && ((rows) => {
      void productPage.then(async ({ data, error }) => {
        signal.throwIfAborted();
        const productRows = await withPricedProducts((error ? [] : data ?? []) as ProductRow[], rows, fetchByIds);
        const partial = await enrichProductImages(mapProducts(productRows, rows), signal);
        if (!signal.aborted && !finished && partial.length) onPartial({ products: partial, source: "supabase", message: "Weitere Preise werden geladen." });
      }).catch(() => undefined);
    }), signal)
  ]);
  signal.throwIfAborted();
  finished = true;

  // Die erste Produktseite ist nur zum Stöbern da (Listen zeigen seit 14.12.2026 nur Artikel mit Preis). Fällt sie
  // aus (z. B. Zeitüberschreitung bei langsamer Verbindung), reichen die Produkte mit Preis; Demo nur ohne beides.
  if ((productError || !firstPage?.length) && (priceError || !priceRows?.length)) {
    return {
      products: await enrichProductImages(demoProducts, signal),
      source: "demo",
      message: productError?.message ?? "Keine Produkte in Supabase gefunden. Demo-Daten aktiv."
    };
  }

  const productRows = await withPricedProducts((productError ? [] : firstPage ?? []) as ProductRow[], priceError ? [] : priceRows ?? [], fetchByIds);
  signal.throwIfAborted();

  const products = await enrichProductImages(mapProducts(productRows, priceError ? [] : priceRows ?? []), signal);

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
  // Je 150 IDs eine Abfrage, alle gleichzeitig (vorher nacheinander).
  const chunks: string[][] = [];
  for (let start = 0; start < missing.length; start += 150) chunks.push(missing.slice(start, start + 150));
  const extra = (await Promise.all(chunks.map((chunk) => fetchByIds(chunk)))).flat();
  return [...firstPage, ...extra.filter((row) => !known.has(row.id))];
}

// Schon geladene Produkte merken: Die zweite Runde (nach allen Preisseiten) fragt nur Neue ab.
const productRowCache = new Map<string, ProductRow>();

async function fetchProductsByIds(ids: string[], signal?: AbortSignal): Promise<ProductRow[]> {
  if (!supabase || !ids.length) return [];
  const missing = ids.filter((id) => !productRowCache.has(id));
  if (missing.length) {
    const request = supabase.from("products").select(PRODUCT_COLUMNS).in("id", missing);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (!error) for (const row of (data ?? []) as ProductRow[]) productRowCache.set(row.id, row);
  }
  return ids.flatMap((id) => productRowCache.get(id) ?? []);
}

async function loadPriceRows(onFirstPage: ((rows: PriceObservationRow[]) => void) | undefined, signal: AbortSignal) {
  if (!supabase) return { data: [] as PriceObservationRow[], error: undefined };

  // Mit Zwischenergebnis: erst die 250 neuesten Preise (Angebote für Start), dann Seiten zu 1000.
  const firstSize = onFirstPage ? 250 : 1_000;
  const pageSize = 1_000;
  const rows: PriceObservationRow[] = [];
  for (let from = 0; ; from += from === 0 ? firstSize : pageSize) {
    const size = from === 0 ? firstSize : pageSize;
    const client = supabase;
    const { data, error } = await retryOnTimeout(() => client
      .from("current_price_observations")
      .select(publicPriceColumns)
      .order("observed_at", { ascending: false })
      .order("id")
      .range(from, from + size - 1).abortSignal(signal), signal);
    signal.throwIfAborted();

    if (error) return { data: rows, error };
    const page = (data ?? []) as unknown as PriceObservationRow[];
    rows.push(...page);
    if (page.length < size) return { data: rows, error: undefined };
    if (from === 0) onFirstPage?.([...rows]);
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
// Bilder nur aus der Datenbank (Betreiberentscheidung 11.12.2026): Packungsfoto, KI-Bild oder neutrales Bild
// des Katalogartikels (public_catalog_articles). Nichts Eingebautes, keine fest hinterlegten Fotos, keine Suche
// bei Open Food Facts aus dem Browser und kein Bild-Zwischenspeicher. Ohne Bild zeigt die Karte die Schrift-Kachel.
async function enrichProductImages(products: GroceryProduct[], signal: AbortSignal) {
  const articles = await loadCatalogArticleFields(products
    .filter((product) => product.articleId && !product.reviewRequired)
    .map((product) => product.articleId!), signal);
  return products.map((original): GroceryProduct => {
    const article = original.articleId ? articles.get(original.articleId) : undefined;
    const product = article ? withCatalogFacts(original, article) : original;
    if (article?.image) return { ...product, ...article.image };
    return { ...product, imageUrl: undefined, imageKind: undefined, imageCredit: undefined };
  });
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
// Schon geladene Katalogfelder merken (erste Preisseite, dann alle Preise): jede Abfrage nur einmal.
const articleFactsCache = new Map<string, CatalogArticleFacts>();

async function loadCatalogArticleFields(articleIds: string[], signal: AbortSignal) {
  const articles = new Map<string, CatalogArticleFacts>();
  const client = supabase;
  const unique = Array.from(new Set(articleIds));
  for (const id of unique) {
    const known = articleFactsCache.get(id);
    if (known) articles.set(id, known);
  }
  const ids = unique.filter((id) => !articleFactsCache.has(id));
  if (!client || !ids.length) return articles;
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += PACKSHOT_CHUNK) chunks.push(ids.slice(index, index + PACKSHOT_CHUNK));
  await Promise.all(chunks.map(async (chunk) => {
    try {
      const { data, error } = await client
        .from("public_catalog_articles")
        .select(CATALOG_ARTICLE_COLUMNS)
        .in("article_id", chunk)
        .abortSignal(signal);
      if (error) return;
      for (const row of (data ?? []) as unknown as CatalogArticleFactsRow[]) {
        const facts = catalogArticleFacts(row);
        articles.set(row.article_id, facts);
        articleFactsCache.set(row.article_id, facts);
      }
    } catch {
      // Ohne Katalogdaten bleibt die Seite benutzbar.
    }
  }));
  return articles;
}
