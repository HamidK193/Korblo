import { getProduct, productsFor, type PriceObservation, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { discountPercent, scopedToNearby } from '@/lib/pricing';

// Reihen der Startseite. Erstes Argument ist immer priceData (der Preisstand aus dem AppState), damit
// der React Compiler sie neu berechnet, sobald sich die Preise ändern (siehe productsFor).

export type HomeRowItem = { product: Product; price: PriceObservation };
type Scope = { nearby: ReadonlySet<string> | null; activeStoreIds: readonly StoreId[] };

// „Angebote in deiner Nähe“: je Produkt das günstigste Angebot in den aktiven Märkten (nur Ketten mit
// Filiale im Umkreis), sortiert nach Rabatt, bei gleichem Rabatt nach Preis.
export function homeOffers(priceData: unknown, { nearby, activeStoreIds }: Scope, limit = 12): HomeRowItem[] {
  return productsFor(priceData).flatMap((item) => {
    const product = scopedToNearby(item, nearby);
    const price = product.prices
      .filter((observation) => activeStoreIds.includes(observation.storeId) && (discountPercent(observation) ?? 0) > 0)
      .sort((a, b) => a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort((a, b) => (discountPercent(b.price) ?? 0) - (discountPercent(a.price) ?? 0) || a.price.price - b.price.price)
    .slice(0, limit);
}

// „Gerade beobachtet“ (nur als Ersatz, wenn es keine Angebote gibt): je Produkt die neueste
// Beobachtung in den aktiven Märkten, die neuesten zuerst.
export function recentlyObserved(priceData: unknown, { nearby, activeStoreIds }: Scope, limit = 12): HomeRowItem[] {
  return productsFor(priceData).flatMap((item) => {
    const product = scopedToNearby(item, nearby);
    const price = product.prices
      .filter((observation) => activeStoreIds.includes(observation.storeId))
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt) || a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort((a, b) => b.price.observedAt.localeCompare(a.price.observedAt) || a.price.price - b.price.price)
    .slice(0, limit);
}

// „Zuletzt angesehen“: das Produkt mit seinen aktuellen Preisen, sonst der gespeicherte Schnappschuss.
// Die Reihenfolge (zuletzt geöffnet zuerst) bleibt.
export function recentlyViewed(_priceData: unknown, snapshots: readonly Product[]): Product[] {
  return snapshots.map((snapshot) => getProduct(snapshot.id) ?? snapshot);
}
