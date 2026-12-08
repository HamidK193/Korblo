import type { PriceObservation, Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { bestTwoStoreSplit, cheapestPrice, totalsPerStore, type CartLine, type SplitPlan, type StoreTotal } from '@/lib/pricing';

// Ein Einkaufsplan für eine Liste: in welchem Markt (oder welchen zwei Märkten) welcher Artikel
// zu welchem Preis gekauft wird. Liste, Marktvergleich, Einkaufsmodus, „Einkauf fertig“ und die
// Startseite lesen alle diesen Plan, damit überall dieselben Preise und dieselbe Summe stehen.
// Summen sind Schätzungen aus Preisbeobachtungen (docs/LISTE_PLAN.md).

// Wahl je Liste: automatisch der günstigste Markt, ein selbst gewählter Markt oder zwei Märkte.
export type PlanChoice = { kind: 'auto' } | { kind: 'store'; storeId: StoreId } | { kind: 'split' };

// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026).
export const SPLIT_TIP_MIN = 1.5;

export type PlanItem = {
  productId: string;
  quantity: number;
  product?: Product;
  // Markt des Artikels im Plan (fehlt, wenn es nirgends einen Preis gibt).
  storeId?: StoreId;
  observation?: PriceObservation;
  lineTotal?: number;
  // Kein Preis im Plan-Markt: günstigster Preis in einem anderen aktiven Markt, nur als Hinweis.
  elsewhere?: PriceObservation;
};

export type MarketOption = StoreTotal & { complete: boolean };

export type ListPlan = {
  mode: 'store' | 'split';
  // Ein Markt oder zwei (Aufteilung), in Einkaufsreihenfolge.
  storeIds: StoreId[];
  // true, wenn die Wahl von der Nutzerin oder dem Nutzer stammt (nicht automatisch).
  chosen: boolean;
  items: PlanItem[];
  total: number;
  // Artikel (Zeilen) mit Preis im Plan und ohne.
  pricedCount: number;
  missingProductIds: string[];
  complete: boolean;
  // Märkte mit allen Artikeln (nach Summe) und mit Lücken (meiste Artikel zuerst).
  completeMarkets: MarketOption[];
  partialMarkets: MarketOption[];
  split?: SplitPlan & { saving: number };
  // Nächster vollständiger Markt nach dem Plan-Markt und der Abstand in Euro.
  runnerUp?: { storeId: StoreId; difference: number };
  // Vorschlag „zwei Märkte“, nur im Ein-Markt-Plan und ab SPLIT_TIP_MIN Ersparnis.
  splitTip?: SplitPlan & { saving: number };
};

const round2 = (value: number) => Math.round(value * 100) / 100;

function priceAt(product: Product | undefined, storeId: StoreId | undefined): PriceObservation | undefined {
  return storeId ? product?.prices.find((price) => price.storeId === storeId) : undefined;
}

// Märkte ordnen: vollständige nach Summe, dann unvollständige nach Anzahl Preise und Summe.
// Märkte ganz ohne Preise fallen weg.
export function marketOptions(lines: CartLine[], products: Product[], storeIds: StoreId[]): { complete: MarketOption[]; partial: MarketOption[] } {
  const totals = totalsPerStore(lines, products, storeIds).map((item) => ({ ...item, complete: item.missingProductIds.length === 0 }));
  return {
    complete: totals.filter((item) => item.complete).sort((a, b) => a.total - b.total),
    partial: totals
      .filter((item) => !item.complete && item.availableCount > 0)
      .sort((a, b) => b.availableCount - a.availableCount || a.total - b.total),
  };
}

export function planForList(lines: CartLine[], products: Product[], storeIds: StoreId[], choice: PlanChoice = { kind: 'auto' }): ListPlan | undefined {
  if (!lines.length) return undefined;
  const find = (id: string) => products.find((product) => product.id === id);
  const { complete, partial } = marketOptions(lines, products, storeIds);
  const auto = complete[0] ?? partial[0];
  const single = complete[0];
  const rawSplit = bestTwoStoreSplit(lines, products, storeIds);
  const saving = rawSplit && single ? Math.max(0, round2(single.total - rawSplit.total)) : 0;
  // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
  // (oder es keinen Markt mit allen Artikeln gibt).
  const split = rawSplit && (!single || saving > 0.004) ? { ...rawSplit, saving } : undefined;

  const chosenStore = choice.kind === 'store' && storeIds.includes(choice.storeId) ? choice.storeId : undefined;
  const useSplit = choice.kind === 'split' && split !== undefined;
  const chosen = useSplit || chosenStore !== undefined;

  // Zwei Märkte: der mit mehr Artikeln zuerst.
  const splitOrder = split
    ? [...split.storeIds].sort((a, b) =>
        Object.values(split.assignments).filter((id) => id === b).length - Object.values(split.assignments).filter((id) => id === a).length)
    : [];
  const planStores: StoreId[] = useSplit ? splitOrder : chosenStore ? [chosenStore] : auto ? [auto.storeId] : [];

  const items: PlanItem[] = lines.map((line) => {
    const product = find(line.productId);
    const storeId = useSplit ? split?.assignments[line.productId] : planStores[0];
    const observation = priceAt(product, storeId);
    const elsewhere = !observation && product?.prices.length ? cheapestPrice(product, storeIds) : undefined;
    return {
      productId: line.productId,
      quantity: line.quantity,
      product,
      storeId: observation ? storeId : undefined,
      observation,
      lineTotal: observation ? round2(observation.price * line.quantity) : undefined,
      elsewhere: elsewhere && storeIds.includes(elsewhere.storeId) ? elsewhere : undefined,
    };
  });

  const total = round2(items.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0));
  const missingProductIds = items.filter((item) => !item.observation).map((item) => item.productId);
  const main = planStores[0];
  const next = useSplit ? undefined : complete.find((item) => item.storeId !== main);
  const mainComplete = !useSplit && complete.some((item) => item.storeId === main);
  return {
    mode: useSplit ? 'split' : 'store',
    storeIds: planStores,
    chosen,
    items,
    total,
    pricedCount: items.length - missingProductIds.length,
    missingProductIds,
    complete: missingProductIds.length === 0,
    completeMarkets: complete,
    partialMarkets: partial,
    split,
    runnerUp: next && mainComplete ? { storeId: next.storeId, difference: round2(next.total - total) } : undefined,
    splitTip: !useSplit && split && single && split.saving >= SPLIT_TIP_MIN ? split : undefined,
  };
}

// Artikel eines Plans nach Markt, in Einkaufsreihenfolge (für den Einkaufsmodus mit zwei Märkten).
// Artikel ohne Preis hängen am ersten Markt, damit nichts verloren geht.
export function itemsByStore(plan: ListPlan): { storeId: StoreId; items: PlanItem[] }[] {
  return plan.storeIds.map((storeId, index) => ({
    storeId,
    items: plan.items.filter((item) => item.storeId === storeId || (index === 0 && !item.storeId)),
  }));
}

// Wie vollständig der Plan ist, in einfachen Worten: „Alle 4 Artikel“ oder
// „3 von 4 · für Bananen fehlt ein Preis“ (bei mehreren: „… für 2 Artikel fehlt ein Preis“).
export function coverageText(plan: ListPlan, nameOf: (productId: string) => string): string {
  const count = plan.items.length;
  if (plan.complete) return count === 1 ? 'Für deinen Artikel' : `Alle ${count} Artikel`;
  const missing = plan.missingProductIds;
  const what = missing.length === 1 ? nameOf(missing[0]) : `${missing.length} Artikel`;
  return `${plan.pricedCount} von ${count} · für ${what} fehlt ein Preis`;
}
