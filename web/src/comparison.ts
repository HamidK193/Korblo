import type { GroceryProduct, PriceObservation } from "./data";
import type { StoreInfo } from "./stores";
import { chainForRetailer, chainName, type ChainId } from "./chains";
import { STALE_AFTER_DAYS } from "./format";

export type Cart = Record<string, number>;

// Märkte im gewählten Umkreis; null = kein Standort gewählt (dann zählt jede Kette).
export type StoreScope = StoreInfo[] | null;

export type PriceWithStore = PriceObservation & {
  chainId?: ChainId;
  // Nächste Filiale der Kette im Umkreis
  store?: StoreInfo;
  // true: genau in dieser Filiale beobachtet; false: in einer anderen Filiale der Kette
  observedAtStore?: boolean;
};

export type CartLine = {
  product: GroceryProduct;
  quantity: number;
  bestPrice?: PriceWithStore;
};

export type ComparisonRow = {
  product: GroceryProduct;
  quantity: number;
  price?: PriceWithStore;
  lineTotal?: number;
};

export type SplitPlan = {
  rows: ComparisonRow[];
  total: number;
  retailerCount: number;
  availableCount: number;
  missingCount: number;
  staleCount: number;
  complete: boolean;
};

export type SingleStorePlan = {
  chainId?: ChainId;
  // Name der Kette („Netto“), ohne Filialort
  retailer: string;
  store?: StoreInfo;
  total: number;
  availableCount: number;
  missingCount: number;
  staleCount: number;
  complete: boolean;
  rows: ComparisonRow[];
};

export type DiscountPreferences = {
  includeAppDiscounts: boolean;
  includePersonalizedDiscounts: boolean;
};

export function isObservationActive(price: PriceObservation, now = new Date()) {
  const observedAt = Date.parse(price.observedAt);
  if (!Number.isFinite(observedAt) || observedAt > now.getTime()) return false;
  if (price.validFrom && startOfDay(price.validFrom) > now.getTime()) return false;
  if (price.validUntil && endOfDay(price.validUntil) < now.getTime()) return false;
  return true;
}

export function isObservationEligible(
  price: PriceObservation,
  preferences: DiscountPreferences,
  now = new Date()
) {
  if (!isObservationActive(price, now)) return false;
  if (price.requiresApp && !preferences.includeAppDiscounts) return false;
  if (price.personalized && !preferences.includePersonalizedDiscounts) return false;
  return true;
}

export function isObservationStale(price: PriceObservation, now = new Date(), maxAgeDays = STALE_AFTER_DAYS) {
  const observedAt = Date.parse(price.observedAt);
  if (Number.isNaN(observedAt)) return true;
  return now.getTime() - observedAt > maxAgeDays * 24 * 60 * 60 * 1_000;
}

export function filterProductsForComparison(
  products: GroceryProduct[],
  preferences: DiscountPreferences,
  now = new Date()
) {
  return products.map((product) => ({
    ...product,
    prices: product.prices.filter((price) => isObservationEligible(price, preferences, now))
  }));
}

// Nur Standard-Supermarktketten (wie in der App) und nur Ketten mit einer Filiale im Umkreis.
// Eine Beobachtung aus einer Filiale im Umkreis bleibt an diese Filiale gebunden; eine Beobachtung
// aus einer anderen Filiale (oder ohne Ort) zählt als Preis der Kette an ihrer nächsten Filiale.
export function getDisplayPrices(product: GroceryProduct, stores: StoreScope): PriceWithStore[] {
  return product.prices.flatMap<PriceWithStore>((price) => {
    const chainId = chainForRetailer(price.retailer);
    if (!chainId) return [];
    if (!stores) return [{ ...price, chainId }];
    const observedStore = storeForLocation(price.locationSourceRef, stores);
    if (observedStore && chainForRetailer(observedStore.retailer) === chainId) {
      return [{ ...price, chainId, store: observedStore, observedAtStore: true }];
    }
    const store = nearestChainStore(chainId, stores);
    return store ? [{ ...price, chainId, store, observedAtStore: false }] : [];
  });
}

export function nearestChainStore(chainId: ChainId, stores: StoreInfo[]) {
  return stores
    .filter((store) => chainForRetailer(store.retailer) === chainId)
    .sort((left, right) => left.distanceKm - right.distanceKm)[0];
}

// locationSourceRef „Open Prices:way/123“ ↔ Filial-ID „way-123“ (OSM-Referenz aus Supabase oder Overpass).
function storeForLocation(locationSourceRef: string | undefined, stores: StoreInfo[]) {
  if (!locationSourceRef) return undefined;
  const ref = locationSourceRef.slice(locationSourceRef.indexOf(":") + 1).replace("/", "-");
  return stores.find((store) => store.id === ref);
}

function latestPricesByStore(
  product: GroceryProduct,
  stores: StoreScope,
  now = new Date()
) {
  const sourcePrices = getDisplayPrices(product, stores).filter((price) => isObservationActive(price, now));
  const latestByPriceCondition = new Map<string, PriceWithStore>();

  sourcePrices.forEach((price) => {
    const key = `${purchaseLocationKey(price)}:${price.articleId ?? product.id}:${priceConditionKey(price)}`;
    const current = latestByPriceCondition.get(key);
    if (!current || isPreferredObservation(price, current)) {
      latestByPriceCondition.set(key, price);
    }
  });

  return [...latestByPriceCondition.values()];
}

export function getBestRetailerPrices(product: GroceryProduct, stores: StoreScope, now = new Date()) {
  const bestByRetailer = new Map<string, PriceWithStore>();
  latestPricesByStore(product, stores, now).forEach((price) => {
    const key = purchaseLocationKey(price);
    const current = bestByRetailer.get(key);
    if (!current || isCheaperOrLessRestrictive(price, current)) {
      bestByRetailer.set(key, price);
    }
  });

  return Array.from(bestByRetailer.values());
}

export function buildCartLines(cart: Cart, products: GroceryProduct[], stores: StoreScope): CartLine[] {
  return Object.entries(cart)
    .map<CartLine | null>(([productId, quantity]) => {
      const product = products.find((item) => item.id === productId);
      if (!product || quantity <= 0) return null;
      return {
        product,
        quantity,
        bestPrice: getCheapest(getBestRetailerPrices(product, stores))
      };
    })
    .filter((line): line is CartLine => line !== null);
}

export function buildSplitPlan(cartLines: CartLine[]): SplitPlan {
  const rows = cartLines.map<ComparisonRow>((line) => ({
    product: line.product,
    quantity: line.quantity,
    price: line.bestPrice,
    lineTotal: line.bestPrice ? line.bestPrice.price * line.quantity : undefined
  }));
  const pricedRows = rows.filter((row) => row.price);
  const retailers = new Set(pricedRows.map((row) => purchaseLocationKey(row.price!)));
  const missingCount = rows.length - pricedRows.length;
  const staleCount = pricedRows.filter((row) => row.price && isObservationStale(row.price)).length;

  return {
    rows,
    total: pricedRows.reduce((sum, row) => sum + (row.lineTotal ?? 0), 0),
    retailerCount: retailers.size,
    availableCount: pricedRows.length,
    missingCount,
    staleCount,
    complete: rows.length > 0 && missingCount === 0
  };
}

export function buildSingleStorePlans(cartLines: CartLine[], stores: StoreScope): SingleStorePlan[] {
  const retailerKeys = new Set<string>();
  cartLines.forEach((line) => {
    latestPricesByStore(line.product, stores).forEach((price) => retailerKeys.add(purchaseLocationKey(price)));
  });

  return Array.from(retailerKeys)
    .map((retailerKey) => {
      const rows = cartLines.map<ComparisonRow>((line) => {
        const price = getCheapest(latestPricesByStore(line.product, stores).filter((candidate) =>
          purchaseLocationKey(candidate) === retailerKey
        ));
        return {
          product: line.product,
          quantity: line.quantity,
          price,
          lineTotal: price ? price.price * line.quantity : undefined
        };
      });
      const availableRows = rows.filter((row) => row.price);
      const missingCount = rows.length - availableRows.length;
      const staleCount = availableRows.filter((row) => row.price && isObservationStale(row.price)).length;
      const chainId = availableRows[0]?.price?.chainId;
      return {
        chainId,
        retailer: chainId ? chainName(chainId) : availableRows[0]?.price?.retailer ?? retailerKey,
        store: chainId && stores ? nearestChainStore(chainId, stores) : undefined,
        total: availableRows.reduce((sum, row) => sum + (row.lineTotal ?? 0), 0),
        availableCount: availableRows.length,
        missingCount,
        staleCount,
        complete: rows.length > 0 && missingCount === 0,
        rows
      };
    })
    .sort((left, right) => {
      if (left.complete !== right.complete) return Number(right.complete) - Number(left.complete);
      if (left.missingCount !== right.missingCount) return left.missingCount - right.missingCount;
      return left.total - right.total;
    });
}

// Aufteilung als Einkaufsstopps: je Kette die Artikel, die dort am günstigsten sind.
export type SplitStop = {
  key: string;
  chainId?: ChainId;
  retailer: string;
  store?: StoreInfo;
  rows: ComparisonRow[];
  total: number;
};

export function splitStops(plan: SplitPlan): SplitStop[] {
  const stops = new Map<string, SplitStop>();
  for (const row of plan.rows) {
    if (!row.price) continue;
    const key = purchaseLocationKey(row.price);
    const stop = stops.get(key) ?? {
      key,
      chainId: row.price.chainId,
      retailer: row.price.chainId ? chainName(row.price.chainId) : row.price.retailer,
      store: row.price.store,
      rows: [],
      total: 0
    };
    stop.rows.push(row);
    stop.total += row.lineTotal ?? 0;
    stops.set(key, stop);
  }
  return Array.from(stops.values()).sort((left, right) => right.rows.length - left.rows.length || right.total - left.total);
}

// Kein Markt hat alles, aufgeteilt bekommt man mehr: dann ist die Aufteilung der Hauptvorschlag.
export function splitFirst(best: SingleStorePlan | undefined, plan: SplitPlan) {
  return Boolean(best && !best.complete && plan.retailerCount > 1 && plan.availableCount > best.availableCount);
}

export function getFeaturedOffers(products: GroceryProduct[], stores: StoreScope) {
  return products
    .map((product) => ({ product, price: getCheapest(getBestRetailerPrices(product, stores)) }))
    .filter((item): item is { product: GroceryProduct; price: PriceWithStore } => Boolean(item.price))
    .sort((left, right) => {
      const sourceScore = Number(right.price.offerType === "sale") - Number(left.price.offerType === "sale");
      return sourceScore || left.price.price - right.price.price;
    })
    .slice(0, 6);
}

export function getCheapest<T extends PriceObservation>(prices: T[]): T | undefined {
  return prices.slice().sort((left, right) => left.price - right.price)[0];
}

export function sameRetailer(left: string, right: string) {
  return normalizeRetailer(left) === normalizeRetailer(right);
}

// Ein Markt im Korbvergleich ist eine Kette (wie in der App), nicht der Beobachtungsort.
function purchaseLocationKey(price: PriceWithStore) {
  return price.chainId ?? normalizeRetailer(price.retailer);
}

export function normalizeRetailer(value: string) {
  return chainForRetailer(value) ?? value.toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim();
}

// In der Filiale im Umkreis beobachtet schlägt eine Beobachtung aus einer anderen Filiale;
// sonst gilt die neueste Beobachtung (bei gleichem Datum die günstigere).
function isPreferredObservation(candidate: PriceWithStore, current: PriceWithStore) {
  if (Boolean(candidate.observedAtStore) !== Boolean(current.observedAtStore)) return Boolean(candidate.observedAtStore);
  return isNewerOrCheaperOnSameDate(candidate, current);
}

function isNewerOrCheaperOnSameDate(candidate: PriceWithStore, current: PriceWithStore) {
  const candidateTime = observationTime(candidate.observedAt);
  const currentTime = observationTime(current.observedAt);
  if (candidateTime !== currentTime) return candidateTime > currentTime;
  return candidate.price < current.price;
}

function priceConditionKey(price: PriceObservation) {
  if (price.personalized) return "personalized-app";
  if (price.requiresApp) return "public-app";
  return "public";
}

function isCheaperOrLessRestrictive(candidate: PriceWithStore, current: PriceWithStore) {
  if (candidate.price !== current.price) return candidate.price < current.price;
  return priceRestrictionRank(candidate) < priceRestrictionRank(current);
}

function priceRestrictionRank(price: PriceObservation) {
  if (price.personalized) return 2;
  if (price.requiresApp) return 1;
  return 0;
}

function observationTime(value: string) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function startOfDay(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return Number.NEGATIVE_INFINITY;
  parsed.setHours(0, 0, 0, 0);
  return parsed.getTime();
}

function endOfDay(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return Number.POSITIVE_INFINITY;
  parsed.setHours(23, 59, 59, 999);
  return parsed.getTime();
}
