import type { PriceObservation, Product } from '@/data/products';
import type { StoreId } from '@/data/stores';

export type CartLine = { productId: string; quantity: number };

export type PriceLevel = 'günstig' | 'normal' | 'teuer';

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export function formatEuro(value: number): string {
  return euro.format(value);
}

// Entfernung mit deutschem Komma: „0,4 km“, „12 km“.
export function formatKm(km: number): string {
  return `${km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

// Kurzes Datum am Preis: „05.12.“; aus einem anderen Jahr „05.12.25“, damit alte Preise nicht neu wirken.
export function shortDate(iso: string, now: Date = new Date()): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return Number(year) === now.getFullYear() ? `${day}.${month}.` : `${day}.${month}.${year.slice(2)}`;
}

// Ganze Tage seit der Beobachtung (nie negativ).
export function daysSince(iso: string, now: Date = new Date()): number {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  const observed = Date.UTC(year, month - 1, day);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - observed) / 86_400_000));
}

const dayMonth = (date: Date) =>
  `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.`;

// Angebotswoche Montag bis Samstag, z. B. "05.10.–10.10."; sonntags die kommende Woche.
export function offerWeekLabel(today: Date = new Date()): string {
  const monday = new Date(today);
  const weekday = today.getDay(); // 0 = Sonntag
  monday.setDate(today.getDate() + (weekday === 0 ? 1 : 1 - weekday));
  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  return `${dayMonth(monday)}–${dayMonth(saturday)}`;
}

// Preise im Umkreis je Händler (docs/KETTEN.md, „Umkreis je Händler“): Netto hat zwei Händler. Ein Preis von
// Netto (Stavenhagen) fällt weg, wenn Netto im Umkreis liegt, aber keine Filiale von Netto (Stavenhagen);
// ebenso Netto Marken-Discount. „Netto“ ohne Händler zählt bei jeder Netto-Filiale. Ohne Standort
// (nearby = null) zählen alle. Danach bleibt je Kette die günstigste Beobachtung (bei Gleichstand die
// neuere), damit Zeile, Preis und Datum aus derselben Beobachtung stammen. Ketten ohne Filiale im
// Umkreis filtert wie bisher activeStoreIds (mit dem Rückfall in sortedPrices).
const noLocation = {};
const scoped = new WeakMap<object, WeakMap<Product, Product>>();
export function scopedToNearby(product: Product, nearby: ReadonlySet<string> | null): Product {
  if (!product.prices.some((price) => price.member)) return product;
  const memoKey = nearby ?? noLocation;
  let byProduct = scoped.get(memoKey);
  if (!byProduct) {
    byProduct = new WeakMap();
    scoped.set(memoKey, byProduct);
  }
  const cached = byProduct.get(product);
  if (cached) return cached;
  const best = new Map<StoreId, PriceObservation>();
  for (const price of product.prices) {
    if (nearby && price.member && nearby.has(price.storeId) && !nearby.has(`${price.storeId}:${price.member}`)) continue;
    const current = best.get(price.storeId);
    if (!current || cheaperObservation(price, current)) best.set(price.storeId, price);
  }
  const prices = product.prices.filter((price) => best.get(price.storeId) === price);
  const result = prices.length === product.prices.length ? product : { ...product, prices };
  byProduct.set(product, result);
  return result;
}

function cheaperObservation(a: PriceObservation, b: PriceObservation): boolean {
  const byCents = Math.round(a.price * 100) - Math.round(b.price * 100);
  return byCents < 0 || (byCents === 0 && a.observedAt > b.observedAt);
}

// Preise nur aus den aktiven Maerkten; hat keiner einen Preis, alle anzeigen statt nichts.
export function sortedPrices(product: Product, storeIds?: StoreId[]): PriceObservation[] {
  const active = storeIds ? product.prices.filter((price) => storeIds.includes(price.storeId)) : product.prices;
  return [...(active.length > 0 ? active : product.prices)].sort((a, b) => a.price - b.price);
}

// undefined, wenn der Artikel noch gar keinen Preis hat (Katalogartikel ohne Beobachtung).
export function cheapestPrice(product: Product, storeIds?: StoreId[]): PriceObservation | undefined {
  return sortedPrices(product, storeIds)[0];
}

export function unitPriceLabel(product: Product, price: number): string {
  const unitLabel = product.unit === 'Stk' ? 'Stk' : product.unit;
  return `${formatEuro(price / product.unitAmount)}/${unitLabel}`;
}

// Ohne Beobachtung (Artikel in keinem aktiven Markt) gibt es keinen Rabatt.
export function discountPercent(observation: PriceObservation | undefined): number | undefined {
  if (!observation?.regularPrice || observation.regularPrice <= observation.price) {
    return undefined;
  }
  return Math.round((1 - observation.price / observation.regularPrice) * 100);
}

export function offerBadgeLabel(observation: PriceObservation | undefined): string | undefined {
  const discount = discountPercent(observation);
  if (discount) return `−${discount} %`;
  return observation?.isOffer || discount === 0 ? 'Angebot' : undefined;
}

export type OfferSort = 'neu' | 'rabatt';

// Angebote ordnen. „neu“ (Standard): nach Beobachtungsdatum, neueste zuerst, bei gleichem Tag
// der höhere Rabatt. „rabatt“: höchster Rabatt zuerst, bei Gleichstand das neuere Angebot.
export function compareOffers(a: PriceObservation, b: PriceObservation, sort: OfferSort): number {
  const byDate = b.observedAt.slice(0, 10).localeCompare(a.observedAt.slice(0, 10));
  const byDiscount = (discountPercent(b) ?? 0) - (discountPercent(a) ?? 0);
  return sort === 'neu' ? byDate || byDiscount : byDiscount || byDate;
}

// Vergleicht den guenstigsten Preis mit dem Durchschnitt der letzten 8 Wochen.
export function priceLevel(product: Product, storeIds?: StoreId[]): { level: PriceLevel; percentVsAverage: number } {
  const average = product.history.reduce((sum, value) => sum + value, 0) / product.history.length;
  const current = cheapestPrice(product, storeIds)?.price ?? average;
  const percentVsAverage = Math.round((current / average - 1) * 100);
  if (percentVsAverage <= -10) {
    return { level: 'günstig', percentVsAverage };
  }
  if (percentVsAverage >= 10) {
    return { level: 'teuer', percentVsAverage };
  }
  return { level: 'normal', percentVsAverage };
}

export type StoreTotal = {
  storeId: StoreId;
  total: number;
  availableCount: number;
  missingProductIds: string[];
};

// Zugriff per ID, einmal je Aufruf gebaut statt products.find in Schleifen. Bei doppelten IDs gilt
// wie bei find der erste Eintrag.
export function productLookup(products: readonly Product[]): (id: string) => Product | undefined {
  const byId = new Map<string, Product>();
  for (const product of products) if (!byId.has(product.id)) byId.set(product.id, product);
  return (id) => byId.get(id);
}

// Summe pro Markt; fehlende Artikel werden nicht mitgezaehlt, sondern ausgewiesen.
export function totalsPerStore(lines: CartLine[], products: Product[], storeIds: StoreId[]): StoreTotal[] {
  const find = productLookup(products);
  return storeIds
    .map((storeId) => {
      let total = 0;
      const missingProductIds: string[] = [];
      for (const line of lines) {
        const product = find(line.productId);
        const observation = product?.prices.find((price) => price.storeId === storeId);
        if (observation) {
          total += observation.price * line.quantity;
        } else {
          missingProductIds.push(line.productId);
        }
      }
      return {
        storeId,
        total: Math.round(total * 100) / 100,
        availableCount: lines.length - missingProductIds.length,
        missingProductIds,
      };
    })
    .sort((a, b) => b.availableCount - a.availableCount || a.total - b.total);
}

export type SplitPlan = {
  storeIds: [StoreId, StoreId];
  total: number;
  assignments: Record<string, StoreId>;
};

// Bestes Paar aus zwei Maerkten, das alle Artikel abdeckt.
export function bestTwoStoreSplit(lines: CartLine[], products: Product[], storeIds: StoreId[]): SplitPlan | undefined {
  const find = productLookup(products);
  let best: SplitPlan | undefined;
  for (let i = 0; i < storeIds.length; i += 1) {
    for (let j = i + 1; j < storeIds.length; j += 1) {
      const pair: [StoreId, StoreId] = [storeIds[i], storeIds[j]];
      let total = 0;
      const assignments: Record<string, StoreId> = {};
      let complete = true;
      for (const line of lines) {
        const product = find(line.productId);
        const options = product?.prices.filter((price) => pair.includes(price.storeId)) ?? [];
        if (options.length === 0) {
          complete = false;
          break;
        }
        const cheapest = options.reduce((a, b) => (a.price <= b.price ? a : b));
        total += cheapest.price * line.quantity;
        assignments[line.productId] = cheapest.storeId;
      }
      if (complete && (!best || total < best.total)) {
        best = { storeIds: pair, total: Math.round(total * 100) / 100, assignments };
      }
    }
  }
  return best;
}

// Abgeschlossener Einkauf; Summe und Ersparnis sind Schaetzungen aus beobachteten Preisen.
export type CompletedTrip = {
  id: string;
  listName: string;
  storeId: StoreId;
  // Bei zwei Märkten beide, in Einkaufsreihenfolge (storeId ist dann der erste).
  storeIds?: StoreId[];
  finishedAt: string;
  itemCount: number;
  total: number;
  // Abstand zum Durchschnittspreis der aktiven Maerkte, nie negativ.
  estimatedSaving: number;
  // Artikel ohne bekannten Preis in diesem Markt (nicht eingerechnet).
  unpricedCount: number;
};

export function tripSummary(
  lines: CartLine[],
  products: Product[],
  storeId: StoreId,
  storeIds: StoreId[],
  // Markt je Artikel bei zwei Märkten; sonst gilt storeId für alle.
  assignments: Record<string, StoreId> = {},
): Pick<CompletedTrip, 'itemCount' | 'total' | 'estimatedSaving' | 'unpricedCount'> {
  let total = 0;
  let estimatedSaving = 0;
  let unpricedCount = 0;
  const find = productLookup(products);
  for (const line of lines) {
    const product = find(line.productId);
    const at = assignments[line.productId] ?? storeId;
    const price = product?.prices.find((item) => item.storeId === at)?.price;
    if (!product || price === undefined) {
      unpricedCount += 1;
      continue;
    }
    const compared = sortedPrices(product, storeIds);
    const average = compared.reduce((sum, item) => sum + item.price, 0) / compared.length;
    total += price * line.quantity;
    estimatedSaving += Math.max(0, average - price) * line.quantity;
  }
  return {
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    total,
    estimatedSaving,
    unpricedCount,
  };
}
