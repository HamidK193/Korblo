import { supabase } from '@/lib/supabase';

// Gleiche Produkte zusammenführen (public_catalog_articles.family_key, z. B. „saskia:still wasser“):
// gleicher Schlüssel und gleiche Größe = Dublette mit anderem Barcode, andere Größe = „Andere Größen“.
// Gleiche Regeln im Web (web/src/families.ts) und im iPhone (ProductFamilies.swift).

// Packung des Artikels aus der Datenbank, z. B. { total: '1.5E+3', unit: 'ml', count: 1, amount: '1.5E+3' }.
export type ArticlePackage = {
  total?: string | number | null;
  unit?: string | null;
  count?: string | number | null;
  amount?: string | number | null;
} | null | undefined;

const toNumber = (value: string | number | null | undefined) => {
  const number = typeof value === 'number' ? value : Number(value ?? Number.NaN);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};
const round = (value: number) => Math.round(value * 1000) / 1000;

// Größenschlüssel: Menge + Einheit aus der Packung („1500 ml“), sonst der normalisierte Text („1,5 l“ → „1.5l“).
export function sizeKey(pack: ArticlePackage, packageSize?: string | null): string | null {
  const total = toNumber(pack?.total);
  const unit = pack?.unit?.trim().toLowerCase();
  if (total && unit) return `${round(total)} ${unit}`;
  const text = (packageSize ?? '').toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');
  return text || null;
}

const decimal = (value: number) => String(round(value)).replace('.', ',');
function amountLabel(value: number, unit: string) {
  if (unit === 'ml') return value >= 1000 ? `${decimal(value / 1000)} l` : `${decimal(value)} ml`;
  if (unit === 'g') return value >= 1000 ? `${decimal(value / 1000)} kg` : `${decimal(value)} g`;
  if (unit === 'each') return `${decimal(value)} Stück`;
  return `${decimal(value)} ${unit}`;
}

// Anzeige der Größe: der Packungstext aus den Daten („1,25 l“, „4 × 120 g“, seit 13.12.2026 einheitlich
// geschrieben, nicht umformatieren); nur ohne Text aus der Packung gebildet („1,5 l“, „6 × 0,33 l“).
export function sizeLabel(pack: ArticlePackage, packageSize?: string | null): string {
  const text = packageSize?.trim();
  if (text) return text;
  const total = toNumber(pack?.total);
  const unit = pack?.unit?.trim().toLowerCase();
  if (total && unit) {
    const count = toNumber(pack?.count);
    const amount = toNumber(pack?.amount);
    return count && count > 1 && amount ? `${decimal(count)} × ${amountLabel(amount, unit)}` : amountLabel(total, unit);
  }
  return 'Größe unbekannt';
}

export type FamilyInfo = { familyKey?: string | null; sizeKey: string | null; hasPrice: boolean; hasImage: boolean };

// Dubletten (gleiche Familie, gleiche Größe) in einer geladenen Liste zu einer Zeile zusammenführen.
// Die Zeile bleibt an der Stelle des ersten Treffers; gezeigt wird der Artikel mit Preis, dann mit Bild,
// sonst der erste. Artikel ohne Familie oder ohne Größe werden nie zusammengeführt.
export function mergeFamilyDuplicates<T>(items: readonly T[], info: (item: T) => FamilyInfo): T[] {
  const result: T[] = [];
  const slots = new Map<string, { index: number; rank: number }>();
  for (const item of items) {
    const { familyKey, sizeKey: size, hasPrice, hasImage } = info(item);
    const rank = (hasPrice ? 2 : 0) + (hasImage ? 1 : 0);
    const key = familyKey && size ? `${familyKey}|${size}` : undefined;
    const slot = key ? slots.get(key) : undefined;
    if (slot) {
      if (rank > slot.rank) {
        result[slot.index] = item;
        slot.rank = rank;
      }
      continue;
    }
    if (key) slots.set(key, { index: result.length, rank });
    result.push(item);
  }
  return result;
}

// Familie und Größe eines Produkts aus dem Katalog (catalogProduct setzt familyKey und sizeKey).
export function productFamilyInfo(product: { familyKey?: string; sizeKey?: string; prices: readonly unknown[]; hasPrice?: boolean; imageUrl: string }): FamilyInfo {
  return {
    familyKey: product.familyKey,
    sizeKey: product.sizeKey ?? null,
    hasPrice: product.prices.length > 0 || product.hasPrice === true,
    hasImage: Boolean(product.imageUrl),
  };
}

export type FamilyArticle = {
  article_id: string;
  package?: ArticlePackage;
  package_size?: string | null;
  has_price?: boolean | null;
  image_url?: string | null;
};
export type FamilyPrice = {
  article_id: string;
  price: number;
  unit_price?: number | null;
  unit?: string | null;
  observed_at: string;
};
export type SizeOption = {
  articleId: string;
  size: string;
  amount?: number;
  price?: number;
  unitPrice?: number;
  unit?: string;
  observedAt?: string;
};

// Andere Größen derselben Familie: je Größe ein Eintrag mit dem günstigsten aktuellen Preis.
// Sortiert nach Grundpreis; Größen ohne Preis kommen zuletzt (kleinste zuerst).
export function familySizes(currentArticleId: string, articles: readonly FamilyArticle[], prices: readonly FamilyPrice[]): SizeOption[] {
  const current = articles.find((article) => article.article_id === currentArticleId);
  const currentSize = current ? sizeKey(current.package, current.package_size) : null;
  const cheapest = new Map<string, FamilyPrice>();
  for (const price of prices) {
    const known = cheapest.get(price.article_id);
    if (!known || price.price < known.price) cheapest.set(price.article_id, price);
  }

  const bySize = new Map<string, { article: FamilyArticle; price?: FamilyPrice }>();
  for (const article of articles) {
    if (article.article_id === currentArticleId) continue;
    const size = sizeKey(article.package, article.package_size) ?? `id:${article.article_id}`;
    if (size === currentSize) continue;
    const price = cheapest.get(article.article_id);
    const known = bySize.get(size);
    const better = !known
      || (price && (!known.price || price.price < known.price.price))
      || (!price && !known.price && Boolean(article.image_url) && !known.article.image_url);
    if (better) bySize.set(size, { article, price });
  }

  return sortSizes([...bySize.values()].map(({ article, price }) => ({
    articleId: article.article_id,
    size: sizeLabel(article.package, article.package_size),
    amount: toNumber(article.package?.total),
    price: price?.price,
    unitPrice: price?.unit_price ?? undefined,
    unit: price?.unit ?? undefined,
    observedAt: price?.observed_at,
  })));
}

// Mit Preis nach Grundpreis (ohne Grundpreis nach Preis dahinter), danach ohne Preis nach Größe.
export function sortSizes(options: readonly SizeOption[]): SizeOption[] {
  const priced = options.filter((option) => option.price !== undefined);
  const unpriced = options.filter((option) => option.price === undefined);
  const unit = (option: SizeOption) => option.unitPrice ?? Number.POSITIVE_INFINITY;
  priced.sort((left, right) => unit(left) - unit(right) || left.price! - right.price!);
  unpriced.sort((left, right) => (left.amount ?? Number.POSITIVE_INFINITY) - (right.amount ?? Number.POSITIVE_INFINITY));
  return [...priced, ...unpriced];
}

// Lädt die anderen Größen eines Artikels (ID aus dem Katalog oder „gtin_…“): Familie aus dem Katalog,
// Preise aus current_price_observations (nur Preise für alle, ohne App- und persönliche Coupons). Ohne Familie leer.
export async function loadFamilySizes(productId: string, signal?: AbortSignal): Promise<SizeOption[]> {
  const gtin = /^gtin_(\d{8,14})$/i.exec(productId)?.[1];
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(productId);
  if (!supabase || (!gtin && !uuid)) return [];
  const ownRequest = supabase.from('public_catalog_articles')
    .select('article_id,family_key')
    .eq(gtin ? 'gtin' : 'article_id', gtin ?? productId.toLowerCase())
    .limit(1);
  if (signal) ownRequest.abortSignal(signal);
  const own = await ownRequest;
  if (own.error) throw new Error(own.error.message);
  const row = own.data?.[0] as { article_id: string; family_key?: string | null } | undefined;
  if (!row?.family_key) return [];

  const familyRequest = supabase.from('public_catalog_articles')
    .select('article_id,package,package_size,has_price,image_url')
    .eq('family_key', row.family_key)
    .order('article_id')
    .limit(100);
  if (signal) familyRequest.abortSignal(signal);
  const family = await familyRequest;
  if (family.error) throw new Error(family.error.message);
  const articles = (family.data ?? []) as FamilyArticle[];
  const ids = articles.filter((article) => article.has_price !== false && article.article_id !== row.article_id).map((article) => article.article_id);
  if (!ids.length) return familySizes(row.article_id, articles, []);

  const priceRequest = supabase.from('current_price_observations')
    .select('article_id,price,unit_price,unit,observed_at')
    .in('article_id', ids)
    .eq('is_personalized', false)
    .eq('requires_app', false)
    .order('price')
    .limit(1000);
  if (signal) priceRequest.abortSignal(signal);
  const prices = await priceRequest;
  if (prices.error) throw new Error(prices.error.message);
  return familySizes(row.article_id, articles, (prices.data ?? []) as FamilyPrice[]);
}
