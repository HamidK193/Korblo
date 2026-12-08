import type { PriceObservation, Product } from '@/data/products';
import type { StoreId } from '@/data/stores';

export type CartLine = { productId: string; quantity: number };

export type PriceLevel = 'günstig' | 'normal' | 'teuer';

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export function formatEuro(value: number): string {
  return euro.format(value);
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

// Zeitraum mehrerer Beobachtungen: „05.12.“, „04.–06.12.“ oder „28.11.–06.12.“.
export function dateRangeLabel(isoDates: readonly string[], now: Date = new Date()): string | undefined {
  const days = [...new Set(isoDates.map((iso) => iso.slice(0, 10)))].sort();
  if (!days.length) return undefined;
  const first = days[0];
  const last = days[days.length - 1];
  if (first === last) return shortDate(first, now);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7) && Number(first.slice(0, 4)) === now.getFullYear();
  return sameMonth ? `${first.slice(8, 10)}.–${shortDate(last, now)}` : `${shortDate(first, now)}–${shortDate(last, now)}`;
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

// Preise nur aus den aktiven Maerkten; hat keiner einen Preis, alle anzeigen statt nichts.
export function sortedPrices(product: Product, storeIds?: StoreId[]): PriceObservation[] {
  const active = storeIds ? product.prices.filter((price) => storeIds.includes(price.storeId)) : product.prices;
  return [...(active.length > 0 ? active : product.prices)].sort((a, b) => a.price - b.price);
}

export function cheapestPrice(product: Product, storeIds?: StoreId[]): PriceObservation {
  return sortedPrices(product, storeIds)[0];
}

export function unitPriceLabel(product: Product, price: number): string {
  const unitLabel = product.unit === 'Stk' ? 'Stk' : product.unit;
  return `${formatEuro(price / product.unitAmount)}/${unitLabel}`;
}

export function discountPercent(observation: PriceObservation): number | undefined {
  if (!observation.regularPrice || observation.regularPrice <= observation.price) {
    return undefined;
  }
  return Math.round((1 - observation.price / observation.regularPrice) * 100);
}

// Vergleicht den guenstigsten Preis mit dem Durchschnitt der letzten 8 Wochen.
export function priceLevel(product: Product, storeIds?: StoreId[]): { level: PriceLevel; percentVsAverage: number } {
  const average = product.history.reduce((sum, value) => sum + value, 0) / product.history.length;
  const current = cheapestPrice(product, storeIds).price;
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

// Summe pro Markt; fehlende Artikel werden nicht mitgezaehlt, sondern ausgewiesen.
export function totalsPerStore(lines: CartLine[], products: Product[], storeIds: StoreId[]): StoreTotal[] {
  return storeIds
    .map((storeId) => {
      let total = 0;
      const missingProductIds: string[] = [];
      for (const line of lines) {
        const product = products.find((item) => item.id === line.productId);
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
  let best: SplitPlan | undefined;
  for (let i = 0; i < storeIds.length; i += 1) {
    for (let j = i + 1; j < storeIds.length; j += 1) {
      const pair: [StoreId, StoreId] = [storeIds[i], storeIds[j]];
      let total = 0;
      const assignments: Record<string, StoreId> = {};
      let complete = true;
      for (const line of lines) {
        const product = products.find((item) => item.id === line.productId);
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
): Pick<CompletedTrip, 'itemCount' | 'total' | 'estimatedSaving' | 'unpricedCount'> {
  let total = 0;
  let estimatedSaving = 0;
  let unpricedCount = 0;
  for (const line of lines) {
    const product = products.find((item) => item.id === line.productId);
    const price = product?.prices.find((item) => item.storeId === storeId)?.price;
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

export type BasketComparison = {
  // Alle aktiven Märkte, sortiert nach Anzahl Preise, dann Summe.
  totals: StoreTotal[];
  // Platz 1: meiste Preise, dann günstigste Summe.
  best?: StoreTotal;
  // Günstigster Markt, der alle Artikel führt.
  singleBest?: StoreTotal;
  split?: SplitPlan;
  // Ersparnis von zwei Märkten gegenüber singleBest; 0, wenn es keine gibt.
  splitSaving: number;
};

// Korbvergleich für Start und Liste; Summen sind Schätzungen aus beobachteten Preisen.
export function compareBasket(lines: CartLine[], products: Product[], storeIds: StoreId[]): BasketComparison {
  if (!lines.length) return { totals: [], splitSaving: 0 };
  const totals = totalsPerStore(lines, products, storeIds);
  const best = totals.find((item) => item.availableCount > 0);
  const singleBest = totals.find((item) => item.missingProductIds.length === 0);
  const split = bestTwoStoreSplit(lines, products, storeIds);
  const splitSaving = split && singleBest ? Math.max(0, Math.round((singleBest.total - split.total) * 100) / 100) : 0;
  return { totals, best, singleBest, split, splitSaving };
}
