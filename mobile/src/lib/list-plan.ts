import type { PriceObservation, Product } from '@/data/products';
import { chainRank, type StoreId } from '@/data/stores';
import type { CartLine, SplitPlan, StoreTotal } from '@/lib/pricing';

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
  // Kein Preis im Plan-Markt: günstigster Preis in einem anderen Markt der Auswahl, nur als Hinweis.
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

// Gleiche Rechnung wie Web und iPhone (docs/LISTE_PLAN.md, „Eine Rechnung auf allen Geräten“):
// Märkte sind die aktiven Standardketten (mit Standort die im Umkreis), jeder Preis in ganzen Cent,
// Zeile = Cent × Menge, Summen in Cent. Bei Gleichstand entscheidet die Reihenfolge der Ketten in
// data/chains.json. Geprüft mit data/fixtures/list-plan-cases.json.
export const toCents = (euro: number) => Math.round(euro * 100);
const toEuro = (cents: number) => cents / 100;

// Preis eines Artikels in einem Markt; bei mehreren Beobachtungen der Kette die günstigste.
function priceAt(product: Product | undefined, storeId: StoreId | undefined): PriceObservation | undefined {
  if (!product || !storeId) return undefined;
  let found: PriceObservation | undefined;
  for (const price of product.prices) {
    if (price.storeId === storeId && (!found || toCents(price.price) < toCents(found.price))) found = price;
  }
  return found;
}

const byChain = (a: StoreId, b: StoreId) => chainRank(a) - chainRank(b);
const byTotal = (a: MarketOption, b: MarketOption) => toCents(a.total) - toCents(b.total) || byChain(a.storeId, b.storeId);

// Märkte ordnen: vollständige nach Summe, dann unvollständige nach Anzahl Preise und Summe.
// Märkte ganz ohne Preise fallen weg.
export function marketOptions(lines: CartLine[], products: Product[], storeIds: StoreId[]): { complete: MarketOption[]; partial: MarketOption[] } {
  const find = (id: string) => products.find((product) => product.id === id);
  const options = [...new Set(storeIds)].sort(byChain).flatMap<MarketOption>((storeId) => {
    let cents = 0;
    const missingProductIds: string[] = [];
    for (const line of lines) {
      const observation = priceAt(find(line.productId), storeId);
      if (observation) cents += toCents(observation.price) * line.quantity;
      else missingProductIds.push(line.productId);
    }
    const availableCount = lines.length - missingProductIds.length;
    return availableCount > 0
      ? [{ storeId, total: toEuro(cents), availableCount, missingProductIds, complete: missingProductIds.length === 0 }]
      : [];
  });
  return {
    complete: options.filter((item) => item.complete).sort(byTotal),
    partial: options
      .filter((item) => !item.complete)
      .sort((a, b) => b.availableCount - a.availableCount || byTotal(a, b)),
  };
}

// Bestes Paar aus zwei Märkten, das alle Artikel abdeckt; je Artikel der günstigere Preis (bei gleichem
// Preis die Kette weiter vorn). Bei gleicher Summe gewinnt das erste Paar in Ketten-Reihenfolge.
function bestSplit(lines: CartLine[], products: Product[], storeIds: StoreId[]): SplitPlan | undefined {
  const find = (id: string) => products.find((product) => product.id === id);
  const ordered = [...storeIds].sort(byChain);
  let best: { plan: SplitPlan; cents: number } | undefined;
  for (let i = 0; i < ordered.length; i += 1) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const pair: [StoreId, StoreId] = [ordered[i], ordered[j]];
      let cents = 0;
      const assignments: Record<string, StoreId> = {};
      let complete = true;
      for (const line of lines) {
        const product = find(line.productId);
        const options = pair.flatMap((storeId) => {
          const observation = priceAt(product, storeId);
          return observation ? [{ storeId, cents: toCents(observation.price) }] : [];
        });
        if (options.length === 0) {
          complete = false;
          break;
        }
        const cheapest = options.reduce((a, b) => (a.cents <= b.cents ? a : b));
        cents += cheapest.cents * line.quantity;
        assignments[line.productId] = cheapest.storeId;
      }
      if (complete && (!best || cents < best.cents)) best = { plan: { storeIds: pair, total: toEuro(cents), assignments }, cents };
    }
  }
  return best?.plan;
}

export function planForList(lines: CartLine[], products: Product[], storeIds: StoreId[], choice: PlanChoice = { kind: 'auto' }): ListPlan | undefined {
  if (!lines.length) return undefined;
  const find = (id: string) => products.find((product) => product.id === id);
  const { complete, partial } = marketOptions(lines, products, storeIds);
  const markets = [...complete, ...partial].map((item) => item.storeId).sort(byChain);
  const auto = complete[0] ?? partial[0];
  const single = complete[0];
  const rawSplit = bestSplit(lines, products, markets);
  const savingCents = rawSplit && single ? Math.max(0, toCents(single.total) - toCents(rawSplit.total)) : 0;
  // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
  // (oder es keinen Markt mit allen Artikeln gibt). Zwei Märkte: der mit mehr Artikeln zuerst.
  const countIn = (storeId: StoreId) => Object.values(rawSplit?.assignments ?? {}).filter((id) => id === storeId).length;
  const split = rawSplit && (!single || savingCents > 0)
    ? {
        ...rawSplit,
        storeIds: [...rawSplit.storeIds].sort((a, b) => countIn(b) - countIn(a) || byChain(a, b)) as [StoreId, StoreId],
        saving: toEuro(savingCents),
      }
    : undefined;

  // Ein gewählter Markt zählt nur, wenn er für diese Liste Preise hat (sonst automatisch).
  const chosenStore = choice.kind === 'store' && markets.includes(choice.storeId) ? choice.storeId : undefined;
  const useSplit = choice.kind === 'split' && split !== undefined;
  const chosen = useSplit || chosenStore !== undefined;
  const planStores: StoreId[] = useSplit && split ? split.storeIds : chosenStore ? [chosenStore] : auto ? [auto.storeId] : [];

  // Kein Preis im Plan-Markt: der günstigste Preis in einem anderen Markt der Auswahl, nur als Hinweis.
  const elsewhereFor = (product: Product | undefined) => {
    let found: PriceObservation | undefined;
    for (const storeId of markets) {
      const observation = priceAt(product, storeId);
      if (observation && (!found || toCents(observation.price) < toCents(found.price))) found = observation;
    }
    return found;
  };

  const items: PlanItem[] = lines.map((line) => {
    const product = find(line.productId);
    const storeId = useSplit ? split?.assignments[line.productId] : planStores[0];
    const observation = priceAt(product, storeId);
    return {
      productId: line.productId,
      quantity: line.quantity,
      product,
      storeId: observation ? storeId : undefined,
      observation,
      lineTotal: observation ? toEuro(toCents(observation.price) * line.quantity) : undefined,
      elsewhere: observation ? undefined : elsewhereFor(product),
    };
  });

  const totalCents = items.reduce((sum, item) => sum + (item.observation ? toCents(item.observation.price) * item.quantity : 0), 0);
  const missingProductIds = items.filter((item) => !item.observation).map((item) => item.productId);
  const main = planStores[0];
  const next = useSplit ? undefined : complete.find((item) => item.storeId !== main);
  const mainComplete = !useSplit && complete.some((item) => item.storeId === main);
  return {
    mode: useSplit ? 'split' : 'store',
    storeIds: planStores,
    chosen,
    items,
    total: toEuro(totalCents),
    pricedCount: items.length - missingProductIds.length,
    missingProductIds,
    complete: missingProductIds.length === 0,
    completeMarkets: complete,
    partialMarkets: partial,
    split,
    runnerUp: next && mainComplete ? { storeId: next.storeId, difference: toEuro(toCents(next.total) - totalCents) } : undefined,
    splitTip: !useSplit && split && single && savingCents >= toCents(SPLIT_TIP_MIN) ? split : undefined,
  };
}

// Überschrift der Antwortkarte: „Am günstigsten“ nur, wenn der Plan alle Artikel abdeckt; sonst
// „Die meisten Artikel bei“. Gleich in web/src/listPlan.ts und ListPlan.headline (iPhone).
export function planHeadline(plan: ListPlan): string {
  if (plan.mode === 'split') return 'Auf zwei Märkte aufgeteilt';
  if (plan.chosen) return 'Dein gewählter Markt';
  return plan.complete ? 'Am günstigsten' : 'Die meisten Artikel bei';
}

// Beschriftung der Summe bei Lücken: „Teilsumme (2 von 3 Artikeln)“; undefined, wenn alles einen Preis hat.
export function partialTotalLabel(plan: ListPlan): string | undefined {
  return plan.complete ? undefined : `Teilsumme (${plan.pricedCount} von ${plan.items.length} Artikeln)`;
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
