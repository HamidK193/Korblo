import { getProduct, productsFor, type PriceObservation, type Product } from '@/data/products';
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

// Startreihen aus allen Preisen: Rückfall, wenn start_page nicht antwortet (lib/start-page.ts), und ohne Standort.
// „Gerade beobachtet“ nur, wenn es keine Angebote gibt. Kategorie-Reihen gibt es seit UX v3 auf Start nicht mehr.
export function localStartRows(priceData: unknown, scope: Scope, shown: StartFilter) {
  const offers = homeOffers(priceData, scope, shown);
  const observed = offers.length ? [] : recentlyObserved(priceData, scope, shown);
  const reduced = reducedOffers(priceData, scope, shown);
  return { offers, observed, reduced };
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

// „Zuletzt angesehen“: das Produkt mit seinen aktuellen Preisen, sonst der gespeicherte Schnappschuss.
// Die Reihenfolge (zuletzt geöffnet zuerst) bleibt. Ohne Preis (z. B. per Barcode geöffnet) fällt es weg.
export function recentlyViewed(_priceData: unknown, snapshots: readonly Product[], shown: StartFilter = all): Product[] {
  return snapshots.map((snapshot) => getProduct(snapshot.id) ?? snapshot).filter((product) => hasAnyPrice(product) && shown(product));
}

// UX v3 (docs/UX_V3_EINFACH.md, „Start“): „Oft gekauft“ und „Angebote für dich“. Grundlage ist nur, was auf dem Gerät
// gezählt wird (lib/often-bought.ts) und die eigenen Einkäufe; kein Profil auf dem Server, kein KI-Modell.

// „Oft gekauft“: erst die am häufigsten gekauften Artikel, dann Favoriten und „Zuletzt angesehen“ (ohne Verlauf nur
// diese). Artikel mit Preis, ohne Doppelte. Ein Bild ist für gemerkte Korbzugänge und Haken optional.
export function oftenBought(_priceData: unknown, ranked: readonly string[], favorites: readonly string[],
  viewed: readonly Product[], shown: StartFilter = all, limit = HOME_ROW_LIMIT): Product[] {
  const candidates = [
    ...ranked.map((id) => getProduct(id)),
    ...favorites.map((id) => getProduct(id)).filter((product) => product && shown(product)),
    ...viewed.map((snapshot) => getProduct(snapshot.id) ?? snapshot).filter(shown),
  ];
  const seen = new Set<string>();
  return candidates.filter((product): product is Product => {
    if (!product || seen.has(product.id) || !hasAnyPrice(product)) return false;
    seen.add(product.id);
    return true;
  }).slice(0, limit);
}

export type BuyingProfile = { categories: ReadonlyMap<string, number>; stores: ReadonlyMap<StoreId, number> };

// Wie oft je Kategorie gekauft wurde (aus „Oft gekauft“) und in welchen Märkten eingekauft wurde (abgeschlossene Einkäufe).
export function buyingProfile(_priceData: unknown, counts: Readonly<Record<string, { n: number }>>,
  trips: readonly { storeId: StoreId; storeIds?: StoreId[] }[]): BuyingProfile {
  const categories = new Map<string, number>();
  for (const [id, entry] of Object.entries(counts)) {
    const categoryId = getProduct(id)?.categoryId;
    if (categoryId) categories.set(categoryId, (categories.get(categoryId) ?? 0) + entry.n);
  }
  const stores = new Map<StoreId, number>();
  for (const trip of trips) {
    for (const storeId of trip.storeIds ?? [trip.storeId]) stores.set(storeId, (stores.get(storeId) ?? 0) + 1);
  }
  return { categories, stores };
}

// „Angebote für dich“: Angebote und „Stark reduziert“ in einer Reihe, ohne Doppelte. Mit Verlauf stehen Angebote aus
// den gekauften Kategorien und Märkten vorn (sonst bleibt die Reihenfolge: die Angebote der Woche, neueste zuerst).
export function offersForYou(offers: readonly HomeRowItem[], reduced: readonly HomeRowItem[], profile: BuyingProfile,
  limit = HOME_ROW_LIMIT): { items: HomeRowItem[]; personal: boolean } {
  const seen = new Set<string>();
  const all = [...offers, ...reduced].filter((item) => !seen.has(item.product.id) && Boolean(seen.add(item.product.id)));
  const topCategory = Math.max(0, ...profile.categories.values());
  const topStore = Math.max(0, ...profile.stores.values());
  if (!topCategory && !topStore) return { items: all.slice(0, limit), personal: false };
  const score = (item: HomeRowItem) => (topCategory ? (profile.categories.get(item.product.categoryId) ?? 0) / topCategory : 0)
    + (topStore ? (profile.stores.get(item.price.storeId) ?? 0) / topStore : 0);
  const ranked = all.map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
  return { items: ranked.slice(0, limit), personal: true };
}
