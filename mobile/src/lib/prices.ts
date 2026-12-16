import { type PriceObservation, type Product, type ProductInfo } from '@/data/products';
import { marketForRetailer } from '@/data/stores';
import { supabase } from '@/lib/supabase';
import { catalogProduct, knownBrandType, type CatalogRow } from '@/lib/catalog';
import { germanDay } from '@/lib/observed-date';
import { openFactsName } from '@/lib/open-facts';

// Oeffentliche, freigegebene Preise (View current_price_observations, Quelle meist Open Prices, ODbL).
export type PriceRow = {
  id: string;
  product_id: string;
  comparison_key: string | null;
  article_id: string;
  article_name: string | null;
  brand_name: string | null;
  // Markenart der Beobachtung (manufacturer, private_label, unbranded, unknown); der Artikel geht vor.
  brand_type?: string | null;
  package: { unit?: string; total?: string; original?: string } | null;
  retailer_name: string;
  price: number;
  regular_price: number | null;
  observed_at: string;
  valid_until: string | null;
  offer_type?: string | null;
  source: string | null;
  source_url: string | null;
  location_label: string | null;
};

// Nährwerte aus Open Food Facts oder einer Schwesterdatenbank (ODbL). Bilder kommen aus der freigegebenen Katalogsicht.
type OffRow = {
  gtin: string;
  nutriscore_grade: string | null;
  nutriments: Record<string, number> | null;
  labels_tags: string[] | null;
  allergens_tags?: string[] | null;
  traces_tags?: string[] | null;
  ingredients_text?: string | null;
  generic_name?: string | null;
  // Produktseite in Open Food Facts, Open Beauty Facts oder Open Pet Food Facts (nennt die Quelle).
  source_url?: string | null;
};

const LABELS: Record<string, string> = {
  'en:vegan': 'Vegan',
  'en:vegetarian': 'Vegetarisch',
  'en:organic': 'Bio',
  'en:no-gmos': 'Ohne Gentechnik',
  'en:no-lactose': 'Laktosefrei',
  'en:gluten-free': 'Glutenfrei',
  'en:fair-trade': 'Fairtrade',
};

// Die 14 Hauptallergene der EU (LMIV Anhang II) in den Bezeichnungen von Open Food Facts (wie web/src/productInfo.ts).
const ALLERGENS: Record<string, string> = {
  'en:gluten': 'Gluten',
  'en:crustaceans': 'Krebstiere',
  'en:eggs': 'Eier',
  'en:fish': 'Fisch',
  'en:peanuts': 'Erdnüsse',
  'en:soybeans': 'Soja',
  'en:milk': 'Milch',
  'en:nuts': 'Schalenfrüchte',
  'en:celery': 'Sellerie',
  'en:mustard': 'Senf',
  'en:sesame-seeds': 'Sesam',
  'en:sulphur-dioxide-and-sulphites': 'Schwefeldioxid und Sulfite',
  'en:lupin': 'Lupinen',
  'en:molluscs': 'Weichtiere',
};

function allergenNames(tags: string[] | null | undefined): string[] {
  return [...new Set((tags ?? []).map((tag) => ALLERGENS[tag]).filter((name): name is string => Boolean(name)))];
}

export function infoFromOff(off: OffRow): ProductInfo {
  const n = off.nutriments ?? {};
  const grade = off.nutriscore_grade?.toUpperCase();
  return {
    nutriScore: grade && 'ABCDE'.includes(grade) && grade.length === 1 ? (grade as ProductInfo['nutriScore']) : undefined,
    labels: [...new Set((off.labels_tags ?? []).map((tag) => LABELS[tag]).filter((label): label is string => Boolean(label)))],
    ean: off.gtin,
    genericName: off.generic_name?.trim() || undefined,
    ingredients: off.ingredients_text?.trim() || undefined,
    allergens: allergenNames(off.allergens_tags),
    traces: allergenNames(off.traces_tags),
    nutrition: {
      energyKcal: n['energy-kcal_100g'],
      fat: n.fat_100g,
      carbs: n.carbohydrates_100g,
      sugar: n.sugars_100g,
      protein: n.proteins_100g,
      salt: n.salt_100g,
    },
    source: `Produktdaten: ${openFactsName(off.source_url)} (ODbL)`,
  };
}

// Preise aelter als 30 Tage gelten als "moeglicherweise veraltet".
export const STALE_AFTER_DAYS = 30;

export function isStale(observedAt: string, now = new Date()): boolean {
  return now.getTime() - new Date(observedAt).getTime() > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

function packageOf(row: PriceRow): { amount: number; unit: Product['unit']; label: string } {
  const total = Number(row.package?.total ?? NaN);
  const unit = row.package?.unit;
  const label = row.package?.original ?? '';
  if (Number.isFinite(total) && (unit === 'g' || unit === 'ml')) {
    return { amount: total / 1000, unit: unit === 'g' ? 'kg' : 'l', label };
  }
  if (Number.isFinite(total) && (unit === 'kg' || unit === 'l')) {
    return { amount: total, unit, label };
  }
  return { amount: 1, unit: 'Stk', label: label || '1 Stück' };
}

// Eine Preiszeile als Beobachtung bei einer Standardkette (andere Händler: undefined). Das Datum ist der
// Kalendertag in deutscher Zeit (docs/SUCHE.md, „Höchstens 14 Tage alt“).
export function observationFromRow(row: PriceRow): PriceObservation | undefined {
  const market = marketForRetailer(row.retailer_name);
  if (!market) return undefined;
  return {
    id: row.id,
    storeId: market.chainId,
    member: market.member,
    price: Number(row.price),
    regularPrice: row.regular_price ? Number(row.regular_price) : undefined,
    source: row.source === 'Preisfuchs Nutzermeldung' ? 'Community' : row.source ?? 'Quelle unbekannt',
    observedAt: germanDay(row.observed_at) ?? row.observed_at.slice(0, 10),
    validUntil: row.valid_until ?? undefined,
    isOffer: row.offer_type ? row.offer_type !== 'regular' : Boolean(row.valid_until || row.regular_price),
    demo: false,
    sourceUrl: row.source_url ?? undefined,
    locationLabel: row.location_label ?? undefined,
  };
}

function withBrandType(article: Product['brandType'], rows: readonly PriceRow[]): Pick<Product, 'brandType'> {
  const brandType = knownBrandType(article, ...rows.map((row) => row.brand_type));
  return brandType ? { brandType } : {};
}

const PAGE_SIZE = 1000;
const CHUNK = 150;
// Katalog-Blöcke: höchstens so viele Abfragen gleichzeitig.
export const CATALOG_PARALLEL = 4;
// Nur die Spalten, die loadRealProducts aus dem Katalog übernimmt (über catalogProduct). has_price
// fehlt mit Absicht: diese Artikel haben einen Preis, und die Unterabfrage dafür ist teuer.
export const CATALOG_COLUMNS = 'article_id,gtin,name,brand_name,brand_type,category,extra_categories,package_size,'
  + 'image_url,image_thumb_url,image_source_url,image_license,image_attribution,image_ai,source_url,labels_tags';

// Führt `task` für alle Einträge aus, höchstens `limit` gleichzeitig; der erste Fehler bricht ab.
async function inParallel<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += CHUNK) result.push(items.slice(index, index + CHUNK));
  return result;
}

// Barcode aus comparison_key ("gtin:<EAN>") bzw. product_id ("gtin_<EAN>").
function gtinOf(row: PriceRow): string | undefined {
  const key = row.comparison_key ?? '';
  if (key.startsWith('gtin:')) return key.slice(5);
  if (row.product_id.startsWith('gtin_')) return row.product_id.slice(5);
  return undefined;
}

// Laedt echte Preise und baut daraus Produkte. Ohne Supabase-Konfiguration: leere Liste (nur Demo-Daten).
// Ohne Verbindung wirft die Funktion, damit die App zwischengespeicherte Preise zeigen kann.
// `signal` bricht alle Abfragen ab (Zeitlimit beim Start, siehe state/app-state.tsx).
export async function loadRealProducts(signal?: AbortSignal): Promise<Product[]> {
  const client = supabase;
  if (!client) return [];

  // Seitenweise, weil Supabase je Abfrage hoechstens 1000 Zeilen liefert.
  const rows: PriceRow[] = [];
  for (;;) {
    const request = client
      .from('current_price_observations')
      .select('id,product_id,article_id,article_name,brand_name,brand_type,package,comparison_key,retailer_name,price,regular_price,observed_at,valid_until,offer_type,source,source_url,location_label')
      .order('id')
      .limit(PAGE_SIZE);
    const last = rows.at(-1);
    if (last) request.gt('id', last.id);
    if (signal) request.abortSignal(signal);
    const { data, error } = await request.returns<PriceRow[]>();
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  const articleIds = [...new Set(rows.map((row) => row.article_id))];
  const articleInfo = new Map<string, CatalogRow>();
  await inParallel(chunks(articleIds), CATALOG_PARALLEL, async (part) => {
    const request = client.from('public_catalog_articles').select(CATALOG_COLUMNS).in('article_id', part);
    if (signal) request.abortSignal(signal);
    const { data } = await request.returns<CatalogRow[]>();
    for (const row of data ?? []) articleInfo.set(row.article_id, row);
  });

  const gtins = [...new Set(rows.map((row) => articleInfo.get(row.article_id)?.gtin ?? gtinOf(row))
    .filter((gtin): gtin is string => Boolean(gtin)))];
  const offByGtin = new Map<string, OffRow>();
  for (const part of chunks(gtins)) {
    const request = client.from('off_products').select('gtin,nutriscore_grade,nutriments,labels_tags,allergens_tags,traces_tags,ingredients_text,generic_name,source_url').in('gtin', part);
    if (signal) request.abortSignal(signal);
    const { data } = await request.returns<OffRow[]>();
    for (const row of data ?? []) offByGtin.set(row.gtin, row);
  }

  const byArticle = new Map<string, PriceRow[]>();
  for (const row of rows) {
    byArticle.set(row.article_id, [...(byArticle.get(row.article_id) ?? []), row]);
  }

  const result: Product[] = [];
  for (const rows of byArticle.values()) {
    const first = rows[0];
    const pack = packageOf(first);
    const article = articleInfo.get(first.article_id);
    const catalog = article ? catalogProduct(article) : undefined;
    const observations = rows.flatMap((row) => observationFromRow(row) ?? []);
    if (observations.length === 0) continue;
    // Mehrere Beobachtungen je Kette: die neueste behalten, bei Netto je Händler (ein Preis von Netto
    // Marken-Discount verdrängt keinen von Netto (Stavenhagen)). Welcher zählt, entscheidet scopedToNearby.
    const latest = new Map<string, PriceObservation>();
    for (const observation of observations.sort((a, b) => b.observedAt.localeCompare(a.observedAt))) {
      const key = observation.member ? `${observation.storeId}:${observation.member}` : observation.storeId;
      if (!latest.has(key)) latest.set(key, observation);
    }
    const prices = [...latest.values()];
    const gtin = catalog?.gtin ?? gtinOf(first);
    const offRow = gtin ? offByGtin.get(gtin) : undefined;
    result.push({
      // product_id is a comparison group, not the identity of a packaged article.
      id: first.article_id,
      gtin,
      name: catalog?.name ?? first.article_name ?? first.product_id,
      brand: catalog?.brand ?? first.brand_name ?? '',
      categoryId: catalog?.categoryId ?? 'sonstiges',
      extraCategoryIds: catalog?.extraCategoryIds,
      packageSize: pack.label || catalog?.packageSize || '',
      unitAmount: pack.amount,
      unit: pack.unit,
      imageUrl: catalog?.imageUrl ?? '',
      imageThumbUrl: catalog?.imageThumbUrl,
      imageCredit: catalog?.imageCredit,
      imageSourcePage: catalog?.imageSourcePage,
      imageAi: catalog?.imageAi,
      productSourcePage: catalog?.productSourcePage,
      info: offRow ? infoFromOff(offRow) : catalog?.info,
      // Markenart des Artikels, sonst die erste bekannte aus den Preisen (Filter „Eigenmarke“).
      ...withBrandType(catalog?.brandType, rows),
      prices,
      // Der echte Verlauf (je Tag der günstigste Preis) wird auf der Produktseite nachgeladen;
      // die aktuellen Preise verschiedener Märkte sind kein Verlauf.
      history: [],
    });
  }
  return result;
}
