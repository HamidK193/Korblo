import { formatReferenceAmount, type BasicSummary } from "./basics";
import { typeName } from "./basicProducts";
import { formatEuro } from "./format";

// Artikel ohne öffentlichen Preis (die meisten im Katalog): sichtbar, aber hinter den Artikeln mit Preis,
// mit „Vergleichbar: … ab …“ aus den Basics und „Preis melden“. Gleiche Regeln wie in den Apps
// (mobile/src/lib/unpriced.ts, iOS CatalogEntry.swift).

export const NO_PRICE_LABEL = "Noch kein Preis";

// Stabil: erst alle mit Preis, dann die ohne, sonst bleibt die Reihenfolge (z. B. alphabetisch vom Server).
export function pricedFirst<T>(items: readonly T[], hasPrice: (item: T) => boolean): T[] {
  const priced: T[] = [];
  const unpriced: T[] = [];
  for (const item of items) (hasPrice(item) ? priced : unpriced).push(item);
  return [...priced, ...unpriced];
}

export type ComparableBasic = { basicId: string; text: string };

// „Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l“; null ohne Typ oder ohne Basics-Preis.
export function comparableBasic(
  basicType: string | null | undefined,
  basics: readonly Pick<BasicSummary, "id" | "name" | "referenceAmount" | "referenceUnit" | "minComparablePrice">[]
): ComparableBasic | null {
  if (!basicType) return null;
  const basic = basics.find((item) => item.id === basicType);
  if (!basic || !Number.isFinite(basic.minComparablePrice)) return null;
  const amount = formatReferenceAmount(basic.referenceAmount, basic.referenceUnit);
  return { basicId: basic.id, text: `Vergleichbar: ${typeName(basic.name)} ab ${formatEuro(basic.minComparablePrice)} je ${amount}` };
}

type ArticleRef = { article_id: string };

// Nächste Katalogseite anhängen, jeden Artikel nur einmal.
export function appendArticles<T extends ArticleRef>(current: readonly T[], next: readonly T[]): T[] {
  const seen = new Set(current.map((article) => article.article_id));
  const added = next.filter((article) => {
    if (seen.has(article.article_id)) return false;
    seen.add(article.article_id);
    return true;
  });
  return [...current, ...added];
}

// Katalogtreffer für „Im Katalog, noch ohne Preis“ unter den Preisen: nur Artikel, die sicher keinen
// Preis haben (hasObservedPrice === false) und nicht schon in der Preisliste stehen (Artikel- oder Produkt-ID).
export function unpricedCatalogExtras<T extends ArticleRef & { product_id?: string | null; hasObservedPrice: boolean | null }>(
  articles: readonly T[],
  shown: readonly { id: string; articleId?: string }[]
): T[] {
  const seen = new Set<string>();
  for (const product of shown) {
    seen.add(product.id.toLowerCase());
    if (product.articleId) seen.add(product.articleId.toLowerCase());
  }
  return articles.filter((article) => {
    const id = article.article_id.toLowerCase();
    const productId = article.product_id?.toLowerCase();
    if (article.hasObservedPrice !== false || seen.has(id) || (productId && seen.has(productId))) return false;
    seen.add(id);
    return true;
  });
}
