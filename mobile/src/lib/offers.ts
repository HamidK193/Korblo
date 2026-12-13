import { categories, inCategory, productsFor, type Category, type PriceObservation, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { compareOffers, scopedToNearby } from '@/lib/pricing';
import type { OfferListSort } from '@/lib/search-filters';

// Tab „Angebote“: je Produkt ein Angebot, gleiche Regeln wie im Web und auf dem iPhone.
export type OfferItem = { product: Product; deal: PriceObservation };

export type OfferOptions = {
  // Märkte im Umkreis je Kette und Händler (nearbyMarketKeys); null ohne Standort.
  nearby: ReadonlySet<string> | null;
  // Gewählte Märkte (Mehrfachwahl), sonst alle aktiven.
  storeIds: readonly StoreId[];
  sort: OfferListSort;
  categoryId?: string;
};

const isDeal = (price: PriceObservation) => price.regularPrice !== undefined && price.regularPrice > price.price;

function compare(sort: OfferListSort) {
  return (a: OfferItem, b: OfferItem) => {
    if (sort === 'newest') return compareOffers(a.deal, b.deal, 'neu');
    if (sort === 'discount') return compareOffers(a.deal, b.deal, 'rabatt');
    // „Niedrigster Preis“: bei gleichem Preis der höhere Rabatt, dann das neuere Angebot.
    return a.deal.price - b.deal.price || compareOffers(a.deal, b.deal, 'rabatt');
  };
}

// Je Produkt das günstigste aktive Angebot (Streichpreis über dem Preis) in den gewählten Märkten, nur mit
// einer Filiale des Händlers im Umkreis (Netto je Händler). `priceData` ist der Preisstand aus dem AppState:
// ein neues Objekt bei neuen Preisen, damit der React Compiler die Liste neu rechnet.
export function offerListing(
  priceData: unknown,
  { nearby, storeIds, sort, categoryId }: OfferOptions,
  source: readonly Product[] = productsFor(priceData),
): OfferItem[] {
  const items: OfferItem[] = [];
  for (const original of source) {
    if (categoryId && !inCategory(original, categoryId)) continue;
    const product = scopedToNearby(original, nearby);
    let deal: PriceObservation | undefined;
    for (const price of product.prices) {
      if (!isDeal(price) || !storeIds.includes(price.storeId)) continue;
      if (!deal || price.price < deal.price) deal = price;
    }
    if (deal) items.push({ product, deal });
  }
  return items.sort(compare(sort));
}

// Gänge mit Angeboten in der aktuellen Auswahl, mit Anzahl, in der Reihenfolge der Kategorien.
export function offerCategories(items: readonly OfferItem[]): { category: Category; count: number }[] {
  return categories
    .map((category) => ({ category, count: items.filter(({ product }) => inCategory(product, category.id)).length }))
    .filter((entry) => entry.count > 0);
}
