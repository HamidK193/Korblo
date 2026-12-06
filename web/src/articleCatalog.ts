import { supabase } from "./supabase";

type CatalogArticleRow = {
  article_id: string;
  name: string;
  brand_name: string | null;
  category: string;
  package_size: string | null;
  image_url: string | null;
  image_thumb_url: string | null;
  image_source_url: string | null;
  image_license: string | null;
  image_attribution: string | null;
};

export type CatalogArticle = CatalogArticleRow & { hasObservedPrice: boolean | null };
export type CatalogCategory = { category: string; article_count: number };
export type CatalogCursor = { name: string; articleId: string };
export type CatalogPage = { articles: CatalogArticle[]; next: CatalogCursor | null };

export const MAX_CATALOG_SEARCH_LENGTH = 80;
const pageSize = 32;

export async function loadCatalogCategories(signal: AbortSignal): Promise<CatalogCategory[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("public_catalog_categories")
    .select("category,article_count")
    .order("category")
    .abortSignal(signal);
  if (error) throw error;
  return data ?? [];
}

export async function loadCatalogPage(
  term: string,
  category: string,
  cursor: CatalogCursor | null,
  signal: AbortSignal
): Promise<CatalogPage> {
  if (!supabase) return { articles: [], next: null };
  const { data, error } = await supabase.rpc("catalog_page", {
    term,
    categories: category ? [category] : null,
    after_name: cursor?.name ?? null,
    after_article: cursor?.articleId ?? null,
    page_size: pageSize
  }).abortSignal(signal);
  if (error) throw error;

  const rows = (data ?? []) as CatalogArticleRow[];
  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  const observed = await loadObservedArticles(page.map(row => row.article_id), signal);

  return {
    articles: page.map(row => ({
      ...row,
      hasObservedPrice: observed?.has(row.article_id) ?? null
    })),
    next: rows.length > pageSize && last ? { name: last.name, articleId: last.article_id } : null
  };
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

function httpsUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function catalogPackshot(article: CatalogArticle) {
  const full = httpsUrl(article.image_url);
  const source = httpsUrl(article.image_source_url);
  const license = article.image_license?.trim();
  const attribution = article.image_attribution?.trim();
  if (!full || !source || !license || !attribution) return null;

  const licenseUrl = license === "CC BY-SA 3.0"
    ? "https://creativecommons.org/licenses/by-sa/3.0/"
    : httpsUrl(license);
  return { full, thumb: httpsUrl(article.image_thumb_url) ?? full, source, license, licenseUrl, attribution };
}
