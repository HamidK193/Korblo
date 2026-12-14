import { getProduct, inCategory, productsFor, type PriceObservation, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import type { KiBasicImages } from '@/lib/ki-basic-images';
import { neutralImageId } from '@/lib/neutral-image';
import { discountPercent, scopedToNearby } from '@/lib/pricing';
import { hasAnyPrice } from '@/lib/unpriced';

// Reihen der Startseite (Bauanleitung in docs/APP_ABGLEICH.md, „Start: neue Reihen“, Vorlage web/src/homeRows.ts).
// Erstes Argument ist immer priceData (der Preisstand aus dem AppState), damit der React Compiler sie neu
// berechnet, sobald sich die Preise ändern (siehe productsFor). Auf Start stehen nur Karten mit Bild.

export const HOME_ROW_LIMIT = 12;

// Kategorie-Reihen in dieser Reihenfolge; „Alle“ öffnet die Kategorie.
export const HOME_CATEGORY_ROWS = [
  { categoryId: 'obst-gemuese', title: 'Obst & Gemüse' },
  { categoryId: 'molkerei-eier', title: 'Molkerei' },
  { categoryId: 'fleisch-fisch', title: 'Fleisch & Wurst' },
  { categoryId: 'getraenke', title: 'Getränke' },
] as const;

export type HomeRowItem = { product: Product; price: PriceObservation };
type Scope = { nearby: ReadonlySet<string> | null; activeStoreIds: readonly StoreId[] };
// Darf das Produkt auf Start stehen? (nur mit Bild; mit Demo-Daten alle, die haben keine Bilder)
export type StartFilter = (product: Product) => boolean;

export function startFilter(kiImages: KiBasicImages | undefined, demo: boolean): StartFilter {
  return (product) => demo || Boolean(kiImages?.has(neutralImageId(product) ?? '') || product.imageThumbUrl || product.imageUrl);
}

const all: StartFilter = () => true;

function isOffer(observation: PriceObservation): boolean {
  return Boolean(observation.isOffer) || (discountPercent(observation) ?? 0) > 0;
}

function newestFirst(a: HomeRowItem, b: HomeRowItem): number {
  return b.price.observedAt.localeCompare(a.price.observedAt) || a.price.price - b.price.price;
}

// Je Produkt die günstigste passende Beobachtung in den aktiven Märkten (nur Ketten mit Filiale im Umkreis).
function cheapestWhere(priceData: unknown, { nearby, activeStoreIds }: Scope, shown: StartFilter,
  match: (observation: PriceObservation) => boolean): HomeRowItem[] {
  return productsFor(priceData).flatMap((item) => {
    if (!shown(item)) return [];
    const product = scopedToNearby(item, nearby);
    const price = product.prices
      .filter((observation) => activeStoreIds.includes(observation.storeId) && match(observation))
      .sort((a, b) => a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  });
}

// „Angebote in deiner Nähe“: Angebote, die neuesten zuerst.
export function homeOffers(priceData: unknown, scope: Scope, shown: StartFilter = all, limit = HOME_ROW_LIMIT): HomeRowItem[] {
  return cheapestWhere(priceData, scope, shown, isOffer).sort(newestFirst).slice(0, limit);
}

// „Stark reduziert“: Angebote mit Normalpreis, nach Rabatt in % (höchster zuerst, bei Gleichstand das neueste).
export function reducedOffers(priceData: unknown, scope: Scope, shown: StartFilter = all, limit = HOME_ROW_LIMIT): HomeRowItem[] {
  const discount = (item: HomeRowItem) => discountPercent(item.price) ?? 0;
  return cheapestWhere(priceData, scope, shown, (observation) => (discountPercent(observation) ?? 0) > 0)
    .sort((a, b) => discount(b) - discount(a) || newestFirst(a, b))
    .slice(0, limit);
}

// Kategorie-Reihe: erst Angebote, dann übrige Preise der Kategorie, je die neuesten zuerst. Artikel aus den
// Reihen darüber (exclude) kommen nicht doppelt.
export function categoryRow(priceData: unknown, scope: Scope, categoryId: string, exclude: ReadonlySet<string>,
  shown: StartFilter = all, limit = HOME_ROW_LIMIT): HomeRowItem[] {
  const inRow: StartFilter = (product) => inCategory(product, categoryId) && !exclude.has(product.id) && shown(product);
  const offers = cheapestWhere(priceData, scope, inRow, isOffer).sort(newestFirst);
  const offered = new Set(offers.map((item) => item.product.id));
  const rest = cheapestWhere(priceData, scope, (product) => inRow(product) && !offered.has(product.id), () => true).sort(newestFirst);
  return [...offers, ...rest].slice(0, limit);
}

// Die vier Kategorie-Reihen nacheinander, ohne Doppelte aus den Reihen darüber; leere Reihen fallen weg.
export function homeCategoryRows(priceData: unknown, scope: Scope, shownAbove: readonly HomeRowItem[], shown: StartFilter = all) {
  const exclude = new Set(shownAbove.map((item) => item.product.id));
  return HOME_CATEGORY_ROWS.map((row) => {
    const items = categoryRow(priceData, scope, row.categoryId, exclude, shown);
    for (const item of items) exclude.add(item.product.id);
    return { ...row, items };
  }).filter((row) => row.items.length);
}

// Startreihen aus allen Preisen: Rückfall, wenn start_page nicht antwortet (lib/start-page.ts), und ohne Standort.
// „Gerade beobachtet“ nur, wenn es keine Angebote gibt.
export function localStartRows(priceData: unknown, scope: Scope, shown: StartFilter) {
  const offers = homeOffers(priceData, scope, shown);
  const observed = offers.length ? [] : recentlyObserved(priceData, scope, shown);
  const reduced = reducedOffers(priceData, scope, shown);
  const categories = homeCategoryRows(priceData, scope, [...offers, ...reduced], shown);
  return { offers, observed, reduced, categories };
}

// „Gerade beobachtet“ (nur als Ersatz, wenn es keine Angebote gibt): je Produkt die neueste
// Beobachtung in den aktiven Märkten, die neuesten zuerst.
export function recentlyObserved(priceData: unknown, { nearby, activeStoreIds }: Scope, shown: StartFilter = all, limit = HOME_ROW_LIMIT): HomeRowItem[] {
  return productsFor(priceData).flatMap((item) => {
    if (!shown(item)) return [];
    const product = scopedToNearby(item, nearby);
    const price = product.prices
      .filter((observation) => activeStoreIds.includes(observation.storeId))
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt) || a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort(newestFirst)
    .slice(0, limit);
}

// „Deine Favoriten“: in der gemerkten Reihenfolge, nur geladene Produkte mit Preis. Ohne Preis stehen sie nur
// unter „Favoriten“ im Korb (Betreiberentscheidung 14.12.2026, gleich wie iPhone und Website).
export function favoriteProducts(_priceData: unknown, ids: readonly string[], shown: StartFilter = all, limit = HOME_ROW_LIMIT): Product[] {
  return ids.flatMap((id) => {
    const product = getProduct(id);
    return product && hasAnyPrice(product) && shown(product) ? [product] : [];
  }).slice(0, limit);
}

// „Zuletzt angesehen“: das Produkt mit seinen aktuellen Preisen, sonst der gespeicherte Schnappschuss.
// Die Reihenfolge (zuletzt geöffnet zuerst) bleibt. Ohne Preis (z. B. per Barcode geöffnet) fällt es weg.
export function recentlyViewed(_priceData: unknown, snapshots: readonly Product[], shown: StartFilter = all): Product[] {
  return snapshots.map((snapshot) => getProduct(snapshot.id) ?? snapshot).filter((product) => hasAnyPrice(product) && shown(product));
}
