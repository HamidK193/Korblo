import type { ArticlePackage } from "./families";
import { supabase } from "./supabase";

export { catalogPackshot } from "./packshot";

type CatalogArticleRow = {
  article_id: string;
  product_id?: string | null;
  gtin?: string | null;
  name: string;
  brand_name: string | null;
  category: string;
  // Erst ab der Kategorien-v2-Migration vorhanden.
  subcategory?: string | null;
  package_size: string | null;
  image_url: string | null;
  image_thumb_url: string | null;
  image_source_url: string | null;
  image_license: string | null;
  image_attribution: string | null;
  image_ai?: boolean | null;
  // Erst ab Migration 20261209150000: Produkttyp für „Vergleichbar: … ab …“ und ob es gerade einen öffentlichen Preis gibt.
  basic_type?: string | null;
  has_price?: boolean | null;
  // Erst ab Migration 20261209160000: gleiches Produkt (andere Barcodes, andere Größen) und die Packung des Artikels.
  family_key?: string | null;
  package?: ArticlePackage;
};

export type CatalogArticle = CatalogArticleRow & { hasObservedPrice: boolean | null };
// category_id und position kommen mit der Kategorien-v2-Migration (position 999 = unbekannter Gang).
export type CatalogCategory = {
  category: string;
  article_count: number;
  category_id?: string | null;
  position?: number | null;
};
export type CatalogSubcategory = {
  category: string;
  subcategory: string;
  article_count: number;
  subcategory_id?: string | null;
  position?: number | null;
};
export type CatalogCursor = { name: string; articleId: string };
export type CatalogPage = { articles: CatalogArticle[]; next: CatalogCursor | null };

export const MAX_CATALOG_SEARCH_LENGTH = 80;
const pageSize = 32;
const unknownPosition = 999;

// Katalog-Abfragen brauchen oft 1–3 s; während die App startet, reißen sie die Zeitgrenze der Datenbank
// (Fehler 57014). Dann nach kurzer Pause noch zweimal versuchen, statt gleich „nicht geladen“ zu zeigen.
const STATEMENT_TIMEOUT = "57014";

export async function retryOnTimeout<T extends { error: { code?: string } | null }>(
  run: () => PromiseLike<T>,
  signal: AbortSignal,
  { tries = 3, waitMs = 800 }: { tries?: number; waitMs?: number } = {}
): Promise<T> {
  let result = await run();
  for (let attempt = 1; attempt < tries && result.error?.code === STATEMENT_TIMEOUT && !signal.aborted; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
    if (signal.aborted) break;
    result = await run();
  }
  return result;
}

export async function loadCatalogCategories(signal: AbortSignal): Promise<CatalogCategory[]> {
  const client = supabase;
  if (!client) return [];
  // "*" funktioniert auch vor der Kategorien-v2-Migration, wenn die Ansicht noch keine position hat.
  const { data, error } = await retryOnTimeout(() => client.from("public_catalog_categories")
    .select("*")
    .order("category")
    .abortSignal(signal), signal);
  if (error) throw error;
  return sortByPosition((data ?? []) as CatalogCategory[]);
}

export async function loadCatalogSubcategories(category: string, signal: AbortSignal): Promise<CatalogSubcategory[]> {
  if (!supabase || !category) return [];
  try {
    const { data, error } = await supabase.from("public_catalog_subcategories")
      .select("category,subcategory,article_count,subcategory_id,position")
      .eq("category", category)
      .order("position")
      .order("subcategory")
      .abortSignal(signal);
    // Ohne Migration fehlt die Ansicht; der Katalog zeigt dann still keine Unterkategorien.
    if (error) return [];
    return (data ?? []) as CatalogSubcategory[];
  } catch {
    return [];
  }
}

export async function loadCatalogPage(
  term: string,
  category: string,
  subcategory: string,
  cursor: CatalogCursor | null,
  signal: AbortSignal,
  size = pageSize
): Promise<CatalogPage> {
  const client = supabase;
  if (!client) return { articles: [], next: null };
  const { data, error } = await retryOnTimeout(() => client.rpc("catalog_page", {
    term,
    categories: category ? [category] : null,
    after_name: cursor?.name ?? null,
    after_article: cursor?.articleId ?? null,
    page_size: size,
    // Nur mit gewählter Unterkategorie senden, damit ältere Datenbanken weiter antworten.
    ...(subcategory ? { subcategories: [subcategory] } : {})
  }).abortSignal(signal), signal);
  if (error) throw error;

  const rows = (data ?? []) as CatalogArticleRow[];
  const page = rows.slice(0, size);
  const last = page.at(-1);
  // has_price kommt direkt aus der Ansicht; nur ältere Datenbanken brauchen die zweite Abfrage.
  const observed = page.every(row => typeof row.has_price === "boolean")
    ? null
    : await loadObservedArticles(page.map(row => row.article_id), signal);

  return {
    articles: page.map(row => ({
      ...row,
      hasObservedPrice: typeof row.has_price === "boolean" ? row.has_price : observed?.has(row.article_id) ?? null
    })),
    next: rows.length > size && last ? { name: last.name, articleId: last.article_id } : null
  };
}

// Array.prototype.sort ist stabil: Gleiche oder fehlende Positionen behalten die Namensreihenfolge des Servers.
function sortByPosition<T extends { position?: number | null }>(rows: T[]) {
  return [...rows].sort((left, right) => (left.position ?? unknownPosition) - (right.position ?? unknownPosition));
}

async function loadObservedArticles(articleIds: string[], signal: AbortSignal): Promise<Set<string> | null> {
  if (!supabase) return null;
  const observed = new Set<string>();
  if (!articleIds.length) return observed;

  const limit = 1_000;
  for (let from = 0; ; from += limit) {
    const { data, error } = await supabase
      .from("current_price_observations")
      .select("article_id")
      .in("article_id", articleIds)
      .order("article_id")
      .order("id")
      .range(from, from + limit - 1)
      .abortSignal(signal);
    if (error) return null;
    for (const row of data ?? []) observed.add(row.article_id);
    if (!data || data.length < limit || observed.size === articleIds.length) return observed;
  }
}

// Artikel ohne Preis zeigt der Katalog nicht (Betreiber 14.12.2026). Ausnahme: der genaue Barcode, damit man
// zu einem gescannten Artikel einen Preis melden kann.
export function shownInCatalog(article: Pick<CatalogArticle, "hasObservedPrice" | "gtin">, term: string): boolean {
  const barcode = term.trim();
  return article.hasObservedPrice === true || (/^\d{8,14}$/.test(barcode) && article.gtin === barcode);
}

const PRICED_BATCH = 100;
const PRICED_TARGET = 24;
const PRICED_ROUNDS = 6;

// Nur etwa jeder zehnte Katalogartikel hat einen Preis: so viele Seiten nachladen, bis genug Artikel mit Preis
// beisammen sind (höchstens sechs Abfragen). Der Cursor zeigt auf die zuletzt gelesene Zeile, auch ohne Preis.
export async function loadPricedCatalogPage(
  term: string,
  category: string,
  subcategory: string,
  cursor: CatalogCursor | null,
  signal: AbortSignal,
  load: typeof loadCatalogPage = loadCatalogPage
): Promise<CatalogPage> {
  const articles: CatalogArticle[] = [];
  let next = cursor;
  for (let round = 0; round < PRICED_ROUNDS; round++) {
    const page = await load(term, category, subcategory, next, signal, PRICED_BATCH);
    articles.push(...page.articles.filter((article) => shownInCatalog(article, term)));
    next = page.next;
    if (!next || articles.length >= PRICED_TARGET) break;
  }
  return { articles, next };
}
