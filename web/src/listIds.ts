import type { GroceryProduct } from "./data";

// Zuordnung zwischen Korb-IDs der Website und Artikel-IDs in Konto-Listen (shared_list_items.product_id).
//
// In Listen (Vertrag mit der App):
//   Katalogartikel        → article_id (UUID als Text)
//   Standardprodukt/Typ   → Typ-ID, z. B. „milk_15“
// Auf der Website heißen Produkte:
//   „milk_15“             Basisprodukt (Typ-ID)              → „milk_15“
//   „milk_15__x1y2“       Variante ohne Katalogartikel       → Typ „milk_15“ (damit die App sie kennt)
//   „article:<uuid>“      geprüfter Katalogartikel           → „<uuid>“
//   „group:<schlüssel>“   Vergleichsgruppe geprüfter Artikel → article_id des Produkts
//   „review:…“            ungeprüfte Zuordnung               → nicht abgleichen (nur in diesem Browser)

const TYPE_ID = /^[a-z0-9][a-z0-9_]*$/i;
const VARIANT_ID = /^([a-z0-9][a-z0-9_]*?)__[a-z0-9]+$/i;
const ARTICLE_PREFIX = "article:";
const BROWSER_BASIC_PREFIX = "browser-basic:";

export function browserBasicId(typeId: string) {
  return `${BROWSER_BASIC_PREFIX}${typeId}`;
}

export function isBrowserBasicId(value: string) {
  return value.startsWith(BROWSER_BASIC_PREFIX);
}

export function browserBasicTypeId(value: string) {
  return isBrowserBasicId(value) ? value.slice(BROWSER_BASIC_PREFIX.length) : undefined;
}

export function isTypeId(value: string) {
  return TYPE_ID.test(value) && !VARIANT_ID.test(value);
}

// Website → Liste. null = nicht abgleichbar, bleibt nur im lokalen Korb.
export function toListProductId(webId: string, product?: GroceryProduct): string | null {
  if (!webId || isBrowserBasicId(webId) || webId.startsWith("review:") || product?.reviewRequired) return null;
  if (webId.startsWith(ARTICLE_PREFIX)) return webId.slice(ARTICLE_PREFIX.length) || null;
  const variant = VARIANT_ID.exec(webId);
  if (variant) {
    const base = product?.sourceProductId ?? variant[1];
    return isTypeId(base) ? base : null;
  }
  if (TYPE_ID.test(webId)) return webId;
  // Vergleichsgruppen und andere Schlüssel: nur mit geprüfter Artikel-ID des Produkts.
  return product?.articleId ?? null;
}

export type ProductIndex = {
  byId: Map<string, GroceryProduct>;
  byArticle: Map<string, GroceryProduct[]>;
  byPriceArticle: Map<string, GroceryProduct[]>;
};

function push(map: Map<string, GroceryProduct[]>, key: string, product: GroceryProduct) {
  const list = map.get(key);
  if (list) {
    if (!list.includes(product)) list.push(product);
  } else {
    map.set(key, [product]);
  }
}

export function indexProducts(products: GroceryProduct[]): ProductIndex {
  const byId = new Map<string, GroceryProduct>();
  const byArticle = new Map<string, GroceryProduct[]>();
  const byPriceArticle = new Map<string, GroceryProduct[]>();
  for (const product of products) {
    if (!byId.has(product.id)) byId.set(product.id, product);
    if (product.reviewRequired) continue;
    if (product.articleId) push(byArticle, product.articleId, product);
    for (const price of product.prices) {
      if (price.articleId) push(byPriceArticle, price.articleId, product);
    }
  }
  return { byId, byArticle, byPriceArticle };
}

// Liste → Website. Gibt die Korb-ID zurück oder undefined, wenn die Website den Artikel (noch) nicht kennt.
// `taken`: schon vergebene Korb-IDs (jede Korbzeile gehört zu genau einem Listenartikel).
// `preferred`: zuletzt auf der Website gewählte Variante für diesen Listenartikel.
export function fromListProductId(
  listId: string,
  index: ProductIndex,
  options: { taken?: { has(id: string): boolean }; preferred?: string } = {}
): string | undefined {
  const free = (product: GroceryProduct | undefined) =>
    product && !options.taken?.has(product.id) ? product.id : undefined;
  const preferred = options.preferred ? index.byId.get(options.preferred) : undefined;
  if (preferred && !preferred.reviewRequired && toListProductId(preferred.id, preferred) === listId) {
    const id = free(preferred);
    if (id) return id;
  }
  if (isTypeId(listId)) return free(index.byId.get(listId));
  return free(index.byId.get(`${ARTICLE_PREFIX}${listId}`))
    ?? index.byArticle.get(listId)?.map(free).find(Boolean)
    ?? index.byPriceArticle.get(listId)?.map(free).find(Boolean);
}

export function articleWebId(articleId: string) {
  return `${ARTICLE_PREFIX}${articleId}`;
}

// UUID einer Katalog-ID, sonst undefined (Typ-IDs lassen sich nicht nachladen).
export function catalogArticleId(listId: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(listId) ? listId : undefined;
}
