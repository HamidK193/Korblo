import type { Product, PriceObservation } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { cheapestPrice, scopedToNearby } from '@/lib/pricing';
import {
  effectiveSort, isBioProduct, isOfferPrice, isPrivateLabel, searchComparator, withRecentPrices,
  type DistanceBranch, type SearchFilters,
} from '@/lib/search-filters';
import { sortPricedFirst } from '@/lib/unpriced';

export type SearchContext = {
  // Aktive Märkte (Marktfilter schon angewendet).
  storeIds: StoreId[];
  // Märkte im Umkreis je Kette und Händler (nearbyMarketKeys); null ohne Standort.
  nearby: ReadonlySet<string> | null;
  // Filialen im Umkreis mit Entfernung; leer ohne Standort (dann keine Sortierung „Entfernung“).
  branches: readonly DistanceBranch[];
  // Heutiger Kalendertag in deutscher Zeit (todayInGermany).
  today: string;
};

// Treffer der Suche filtern und sortieren (docs/SUCHE.md, „Filter, Sortierung und Umkreis“): zuerst fallen
// Beobachtungen älter als 14 Tage weg (Filter an), dann zählen nur Preise im Umkreis je Händler, je Kette der
// günstigste; daraus der gezeigte Preis. Artikel mit Preis nach der Sortierung („Empfohlen“ = Reihenfolge der
// Suche), dahinter die ohne Preis in der Reihenfolge des Katalogs.
export function searchResults(found: readonly Product[], filters: SearchFilters, context: SearchContext): Product[] {
  const { storeIds, nearby, branches, today } = context;
  const shown = (product: Product) => cheapestPrice(product, storeIds);
  const hasPrice = (product: Product) => Boolean(shown(product));
  const filtered = found
    .map((product) => scopedToNearby(filters.onlyRecent ? withRecentPrices(product, today) : product, nearby))
    .filter((p) => !filters.storeIds || p.prices.some((price) => storeIds.includes(price.storeId)))
    .filter((p) => !filters.onlyDeals || p.prices.some((price) => storeIds.includes(price.storeId) && isOfferPrice(price)))
    .filter((p) => !filters.onlyBio || isBioProduct(p))
    .filter((p) => !filters.onlyPrivateLabel || isPrivateLabel(p))
    // Wie „Nur Angebote“: ohne Preis der letzten 14 Tage kein Treffer (statt „Noch kein Preis“ bei altem Preis).
    .filter((p) => !filters.onlyRecent || hasPrice(p));
  const sort = effectiveSort(filters.sort, branches.length > 0);
  return sortPricedFirst(filtered, hasPrice, searchComparator(filtered.filter(hasPrice), sort, shown, branches));
}

export type MarketGroup = { storeId: StoreId; observedAt: string; items: { product: Product; observation: PriceObservation }[] };
export function groupByMarket(products: Product[], storeIds: StoreId[]): MarketGroup[] {
  const groups = new Map<StoreId, MarketGroup>();
  for (const product of products) for (const observation of product.prices) {
    if (!storeIds.includes(observation.storeId)) continue;
    const group = groups.get(observation.storeId) ?? { storeId: observation.storeId, observedAt: observation.observedAt, items: [] };
    group.observedAt = group.observedAt > observation.observedAt ? group.observedAt : observation.observedAt;
    group.items.push({ product, observation });
    groups.set(group.storeId, group);
  }
  return [...groups.values()].map((group) => ({ ...group, items: group.items.sort((a, b) => a.observation.price - b.observation.price || a.product.id.localeCompare(b.product.id)) }));
}
