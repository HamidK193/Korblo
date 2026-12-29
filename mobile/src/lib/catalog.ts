import { categories, getProduct, inCategory, products, rememberCatalogProducts, type BrandType, type Product } from '@/data/products';
import { basicTypeProduct } from '@/lib/basket-prices';
import { isBasicTypeId, loadBasicTypeMetadata } from '@/lib/basics';
import { sizeKey, type ArticlePackage } from '@/lib/families';
import { supabase } from '@/lib/supabase';
import { matchesSearch, matchRank, searchWords } from '@/lib/search-words';

export type CatalogRow = {
  article_id: string;
  product_id: string;
  gtin: string | null;
  name: string;
  brand_name: string | null;
  // Markenart (manufacturer, private_label, unbranded, unknown); fehlt in älteren Zwischenständen.
  brand_type?: string | null;
  category: string | null;
  package_size: string | null;
  image_url: string | null;
  image_thumb_url: string | null;
  image_source_url: string | null;
  image_license: string | null;
  image_attribution: string | null;
  // Erst ab Migration 20261208170000: true bei freigegebenem KI-Bild.
  image_ai?: boolean | null;
  // Erst ab Migration 20261209140000: weitere Gänge (Kategorienamen wie category).
  extra_categories?: string[] | null;
  source_url: string | null;
  labels_tags: string[] | null;
  // Erst ab Migration 20261209150000: Produkttyp und ob es gerade einen öffentlichen Preis gibt.
  basic_type?: string | null;
  has_price?: boolean | null;
  search_kind?: string | null;
  // Erst ab Migration 20261209160000: gleiches Produkt (andere Barcodes, Größen) und Packung des Artikels.
  family_key?: string | null;
  package?: ArticlePackage;
};

// Katalognamen je App-Kategorie (data/categories.json). Frühere Namen bleiben im Filter,
// bis der Katalog neu zugeordnet ist; angezeigt werden nur die neuen.
const CATEGORY_GROUPS: Record<string, string[]> = Object.fromEntries(
  categories.map((category) => [category.id, [category.label, ...(category.legacy ?? [])]]),
);

export function catalogCategoryId(category: string | null | undefined): string {
  return Object.entries(CATEGORY_GROUPS).find(([, values]) => category && values.includes(category))?.[0] ?? 'sonstiges';
}

// Erste bekannte Markenart (Artikel vor Preis); „unknown“, leer und fremde Werte zählen nicht.
export function knownBrandType(...values: readonly (string | null | undefined)[]): BrandType | undefined {
  return values.find((value): value is BrandType => value === 'manufacturer' || value === 'private_label' || value === 'unbranded');
}

function extraCategoryIds(row: CatalogRow): Pick<Product, 'extraCategoryIds'> {
  const main = catalogCategoryId(row.category);
  const ids = (row.extra_categories ?? []).map(catalogCategoryId).filter((id) => id !== 'sonstiges' && id !== main);
  return ids.length ? { extraCategoryIds: Array.from(new Set(ids)) } : {};
}

function packshot(
  url: string | null | undefined,
  thumbnail: string | null | undefined,
  source: string | null | undefined,
  license: string | null | undefined,
  attribution: string | null | undefined,
  ai?: boolean | null,
): Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'imageCredit' | 'imageSourcePage' | 'imageAi'> {
  if (!url?.startsWith('https://') || !source?.startsWith('https://') || !license?.trim() || !attribution?.trim()) {
    return { imageUrl: '' };
  }
  return {
    imageUrl: url,
    imageThumbUrl: thumbnail?.startsWith('https://') ? thumbnail : undefined,
    imageCredit: `${attribution} · ${license}`,
    imageSourcePage: source,
    ...(ai ? { imageAi: true } : {}),
  };
}

function withBrandType(...values: readonly (string | null | undefined)[]): Pick<Product, 'brandType'> {
  const brandType = knownBrandType(...values);
  return brandType ? { brandType } : {};
}

// Menge für den Grundpreis aus „500 g“ oder „1,5 l“; sonst 1 Stück.
export function packageAmount(label: string | null | undefined): Pick<Product, 'unitAmount' | 'unit'> {
  const pack = label?.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)$/i);
  const amount = pack ? Number(pack[1].replace(',', '.')) : 0;
  const unit = pack?.[2].toLowerCase();
  return {
    unitAmount: amount > 0 ? amount / (unit === 'g' || unit === 'ml' ? 1000 : 1) : 1,
    unit: unit === 'kg' || unit === 'g' ? 'kg' : unit === 'l' || unit === 'ml' ? 'l' : 'Stk',
  };
}

export function catalogProduct(row: CatalogRow): Product {
  return {
    id: row.article_id,
    gtin: row.gtin ?? undefined,
    name: row.name,
    brand: row.brand_name ?? '',
    categoryId: catalogCategoryId(row.category),
    ...extraCategoryIds(row),
    packageSize: row.package_size || 'Packung unbekannt',
    ...packageAmount(row.package_size),
    ...packshot(row.image_url, row.image_thumb_url, row.image_source_url, row.image_license, row.image_attribution, row.image_ai),
    info: row.gtin ? {
      ean: row.gtin,
      labels: row.labels_tags?.includes('en:organic') ? ['Bio'] : [],
      nutrition: {},
    } : undefined,
    prices: [],
    history: [],
    ...(row.basic_type ? { basicType: row.basic_type } : {}),
    ...(typeof row.has_price === 'boolean' ? { hasPrice: row.has_price } : {}),
    ...(row.search_kind ? { searchKind: row.search_kind } : {}),
    ...(row.family_key ? { familyKey: row.family_key, sizeKey: sizeKey(row.package, row.package_size) ?? undefined } : {}),
    ...withBrandType(row.brand_type),
  };
}

// Nächste Katalogseite anhängen: jeder Artikel einmal, an seiner ersten Stelle, mit den neuesten Daten.
export function mergeCatalogItems<T extends { id: string }>(current: readonly T[], next: readonly T[]): T[] {
  const items = new Map(current.map((item) => [item.id, item]));
  for (const item of next) items.set(item.id, item);
  return [...items.values()];
}

export const CATALOG_PAGE_SIZE = 40;
export type CatalogCursor = { name: string; articleId: string };
export type CatalogPage = { items: Product[]; next?: CatalogCursor };

// Zeitüberschreitung der Datenbank (Fehler 57014): Der erste catalog_page-Aufruf nach einer Pause kann sie noch
// reißen, bis die Suche auf dem Server umgebaut ist, vor allem wenn parallel Datenläufe schreiben (Koordination
// 14.12.2026). Dann nach kurzer Pause noch zweimal versuchen (0,8 s, dann 1,6 s), statt gleich „nicht geladen“ zu
// zeigen; gleich wie die Website (retryOnTimeout in web/src/articleCatalog.ts).
const STATEMENT_TIMEOUT = '57014';

export async function retryOnTimeout<T extends { error: { code?: string } | null }>(
  run: () => PromiseLike<T>,
  signal?: AbortSignal,
  { tries = 3, waitMs = 800 }: { tries?: number; waitMs?: number } = {},
): Promise<T> {
  let result = await run();
  for (let attempt = 1; attempt < tries && result.error?.code === STATEMENT_TIMEOUT && !signal?.aborted; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
    if (signal?.aborted) break;
    result = await run();
  }
  return result;
}

// `onlyPriced`: nur Artikel mit Preis, auch beim Blättern (catalog_page.only_priced, seit 14.12.2026) – für Suche und
// Kategorie. Barcode, Kassenbon und alte Korb-IDs fragen weiter den ganzen Katalog.
export async function loadCatalogPage(
  query: string,
  category?: string,
  cursor?: CatalogCursor,
  signal?: AbortSignal,
  { onlyPriced = false }: { onlyPriced?: boolean } = {},
): Promise<CatalogPage> {
  const client = supabase;
  if (!client) return { items: [] };
  const { data, error } = await retryOnTimeout(() => {
    const request = client.rpc('catalog_page', {
      term: query.trim(),
      categories: category ? CATEGORY_GROUPS[category] ?? null : null,
      after_name: cursor?.name ?? null,
      after_article: cursor?.articleId ?? null,
      page_size: CATALOG_PAGE_SIZE,
      ...(onlyPriced ? { only_priced: true } : {}),
    });
    if (signal) request.abortSignal(signal);
    return request.returns<CatalogRow[]>();
  }, signal);
  if (error) throw new Error(error.message);
  if (data && !Array.isArray(data)) throw new Error('Ungültige Katalogantwort.');
  const rows = data ?? [];
  const last = rows.length > CATALOG_PAGE_SIZE ? rows[CATALOG_PAGE_SIZE - 1] : undefined;
  const observations = new Map(products.map((product) => [product.id, product]));
  return {
    items: rows.slice(0, CATALOG_PAGE_SIZE).map((row) => {
      const item = catalogProduct(row);
      const observed = observations.get(item.id);
      return observed ? {
        ...item,
        unitAmount: observed.unitAmount,
        unit: observed.unit,
        info: observed.info ?? item.info,
        prices: observed.prices,
        history: observed.history,
        ...withBrandType(item.brandType, observed.brandType),
      } : item;
    }),
    next: last ? { name: last.name, articleId: last.article_id } : undefined,
  };
}

// `failed`: Mindestens eine Abfrage ist gescheitert (Netz, Server) – „nicht gefunden“ ist dann nicht sicher.
export async function hydrateCatalogProducts(ids: readonly string[], signal?: AbortSignal): Promise<{ failed: boolean }> {
  const unknown = Array.from(new Set(ids)).filter((id) => !getProduct(id));
  const articles = unknown.filter((id) => /^(?:gtin_\d{8,14}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(id));
  const types = unknown.filter(isBasicTypeId);
  let failed = false;
  const typeLookup = loadBasicTypeMetadata(types, signal).then((metadata) => {
    if (signal?.aborted || !metadata.length) return;
    rememberCatalogProducts(metadata.filter((type) => !getProduct(type.basicType)).map(basicTypeProduct));
  }).catch(() => { failed = true; });
  for (let offset = 0; offset < articles.length && !signal?.aborted; offset += 6) {
    const resolved = await Promise.all(articles.slice(offset, offset + 6).map(async (id) => {
      const { items } = await loadCatalogPage(id, undefined, undefined, signal).catch(() => {
        failed = true;
        return { items: [] };
      });
      const match = items.find((item) => item.id === id.toLowerCase() || (item.gtin && `gtin_${item.gtin}` === id.toLowerCase()));
      return match ? { ...match, id } : undefined;
    }));
    if (!signal?.aborted) rememberCatalogProducts(resolved.filter((item): item is Product => item !== undefined));
  }
  await typeLookup;
  return { failed };
}

const wordsCache = new WeakMap<Product, string[]>();
function productWords(product: Product): string[] {
  let words = wordsCache.get(product);
  if (!words) {
    words = searchWords([product.name, product.brand, product.gtin, ...(product.keywords ?? [])].join(' '));
    wordsCache.set(product, words);
  }
  return words;
}

export function isCatalogBarcode(query: string): boolean {
  return /^[0-9]{8,14}$/.test(query.trim());
}

export function searchCatalog(items: Product[], query: string, category?: string): Product[] {
  const terms = searchWords(query);
  const code = query.trim();
  const barcode = isCatalogBarcode(code);
  return items.filter((product) => {
    if (category && !inCategory(product, category)) return false;
    if (!terms.length) return true;
    if (barcode) return (product.gtin ?? product.info?.ean) === code;
    return matchesSearch(terms, productWords(product));
  });
}

// Treffer, die die Sache selbst sind („Milch“, „Vollmilch“), vor solchen, die das Suchwort nur am
// Wortanfang tragen („Milchschokolade“); sonst bleibt die Reihenfolge (matchRank in search-words.ts).
// Gleiche Regel wie auf dem iPhone und im Web: danach Artikel mit Preis zuerst (searchResults).
export function rankSearchHits(items: readonly Product[], query: string): Product[] {
  const terms = searchWords(query);
  if (!terms.length) return [...items];
  const ranked = items.map((product, index) => ({ product, index, rank: matchRank(terms, productWords(product)) }));
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map((entry) => entry.product);
}
