import { translate, type Translate } from '@/i18n/catalog';
import type { PriceObservation, Product } from '@/data/products';
import { chainRank, type StoreId } from '@/data/stores';
import { productLookup, type CartLine, type SplitPlan, type StoreTotal } from '@/lib/pricing';

// Ein Einkaufsplan für eine Liste: in welchem Markt welcher Artikel
// zu welchem Preis gekauft wird. Liste, Marktvergleich, Einkaufsmodus, „Einkauf fertig“ und die
// Startseite lesen alle diesen Plan, damit überall dieselben Preise und dieselbe Summe stehen.
// Summen sind Schätzungen aus Preisbeobachtungen (docs/LISTE_PLAN.md).

// Wahl je Liste: automatisch, ein Laden, günstigster Preis je Artikel oder eine feste Marktauswahl.
export type PlanChoice = { kind: 'auto' | 'single' | 'cheapest' | 'split' | 'split3' } | { kind: 'store'; storeId: StoreId };

// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026). Drei Märkte
// müssen mindestens so viel günstiger sein als die beste Lösung mit weniger Märkten.
export const SPLIT_TIP_MIN = 1.5;

export type PlanOptions = {
  // Korblo Plus: Aufteilen auf drei Märkte (kostenlos zwei, docs/MONETARISIERUNG.md).
  threeMarkets?: boolean;
};

// Aufteilung auf drei Märkte (Regel 6a in docs/LISTE_PLAN.md).
export type ThreeSplitPlan = {
  storeIds: [StoreId, StoreId, StoreId];
  total: number;
  assignments: Record<string, StoreId>;
  // Ersparnis gegenüber dem günstigsten vollständigen Markt (0 ohne einen), wie bei zwei Märkten.
  saving: number;
  // Ersparnis gegenüber der besten Lösung mit weniger Märkten (zwei Märkte, sonst einer); 0, wenn keine alles abdeckt.
  extraSaving: number;
};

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
  choice: PlanChoice;
  pricePerItem: boolean;
  // Tatsächlich zugeordnete Märkte in Einkaufsreihenfolge.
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
  // Vorschlag „zwei Märkte“, nur im Ein-Markt-Plan und ab SPLIT_TIP_MIN Ersparnis (nicht neben threeTip).
  splitTip?: SplitPlan & { saving: number };
  // Nur mit Plus: Aufteilung auf drei Märkte, wenn sie alles abdeckt und mindestens SPLIT_TIP_MIN günstiger
  // ist als die beste Lösung mit weniger Märkten (oder keine solche alles abdeckt).
  three?: ThreeSplitPlan;
  // Nur mit Plus: der Tipp nennt drei Märkte statt zwei (Ein-Markt-Plan, es gibt einen vollständigen Markt).
  threeTip?: ThreeSplitPlan;
  // Ohne Plus: drei Märkte würden sich lohnen. Leiser Hinweis im Vergleich, nie als Tipp in der Liste.
  threeTeaser?: { extraSaving: number };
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
  const find = productLookup(products);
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

// Alle Gruppen aus `size` Märkten in Ketten-Reihenfolge (Lidl+Rewe vor Lidl+Edeka vor Rewe+Edeka).
function groups<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, index) => groups(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

// Beste Gruppe aus `size` Märkten, die alle Artikel abdeckt; je Artikel der günstigste Preis der Gruppe (bei
// gleichem Preis die Kette weiter vorn). Bei gleicher Summe gewinnt die erste Gruppe in Ketten-Reihenfolge.
function bestStoreGroup(lines: CartLine[], find: (id: string) => Product | undefined, storeIds: StoreId[], size: number) {
  let best: { storeIds: StoreId[]; cents: number; assignments: Record<string, StoreId> } | undefined;
  for (const group of groups([...storeIds].sort(byChain), size)) {
    let cents = 0;
    const assignments: Record<string, StoreId> = {};
    let complete = true;
    for (const line of lines) {
      const product = find(line.productId);
      const options = group.flatMap((storeId) => {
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
    if (complete && (!best || cents < best.cents)) best = { storeIds: group, cents, assignments };
  }
  return best;
}

// Einkaufsreihenfolge einer Aufteilung: der Markt mit mehr Artikeln zuerst (gleich: Kette weiter vorn).
function byItemCount(storeIds: StoreId[], assignments: Record<string, StoreId>): StoreId[] {
  const countIn = (storeId: StoreId) => Object.values(assignments).filter((id) => id === storeId).length;
  return [...storeIds].sort((a, b) => countIn(b) - countIn(a) || byChain(a, b));
}

export function planForList(
  lines: CartLine[], products: Product[], storeIds: StoreId[], choice: PlanChoice = { kind: 'auto' }, options: PlanOptions = {},
): ListPlan | undefined {
  if (!lines.length) return undefined;
  const find = productLookup(products);
  const { complete, partial } = marketOptions(lines, products, storeIds);
  const markets = [...complete, ...partial].map((item) => item.storeId).sort(byChain);
  const auto = complete[0] ?? partial[0];
  const single = complete[0];
  const rawPair = bestStoreGroup(lines, find, markets, 2);
  const savingCents = rawPair && single ? Math.max(0, toCents(single.total) - rawPair.cents) : 0;
  // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
  // (oder es keinen Markt mit allen Artikeln gibt). Zwei Märkte: der mit mehr Artikeln zuerst.
  const split: (SplitPlan & { saving: number }) | undefined = rawPair && (!single || savingCents > 0)
    ? {
        storeIds: byItemCount(rawPair.storeIds, rawPair.assignments) as [StoreId, StoreId],
        total: toEuro(rawPair.cents),
        assignments: rawPair.assignments,
        saving: toEuro(savingCents),
      }
    : undefined;

  // Drei Märkte (Regel 6a): nur wenn sie alles abdecken und mindestens SPLIT_TIP_MIN günstiger sind als die
  // beste Lösung mit weniger Märkten (zwei Märkte, sonst einer); deckt keine solche alles ab, reicht das Abdecken.
  const rawThree = bestStoreGroup(lines, find, markets, 3);
  const fewerCents = rawPair ? rawPair.cents : single ? toCents(single.total) : undefined;
  const qualifies = rawThree && (fewerCents === undefined || fewerCents - rawThree.cents >= toCents(SPLIT_TIP_MIN));
  const three: ThreeSplitPlan | undefined = rawThree && qualifies
    ? {
        storeIds: byItemCount(rawThree.storeIds, rawThree.assignments) as [StoreId, StoreId, StoreId],
        total: toEuro(rawThree.cents),
        assignments: rawThree.assignments,
        saving: single ? toEuro(Math.max(0, toCents(single.total) - rawThree.cents)) : 0,
        extraSaving: fewerCents === undefined ? 0 : toEuro(fewerCents - rawThree.cents),
      }
    : undefined;
  // Drei Märkte nur mit Plus; ohne Plus (oder wenn Plus endet) fällt die Wahl auf automatisch zurück.
  const offeredThree = options.threeMarkets ? three : undefined;

  // Ein gewählter Markt zählt nur, wenn er für diese Liste Preise hat (sonst automatisch).
  const chosenStore = choice.kind === 'store' && markets.includes(choice.storeId) ? choice.storeId : undefined;
  const planSplit = choice.kind === 'split3' && offeredThree ? offeredThree : choice.kind === 'split' && split ? split : undefined;
  const chosen = planSplit !== undefined || chosenStore !== undefined || choice.kind === 'single' || choice.kind === 'cheapest';
  const bestPrices = lines.map(({ productId }) => {
    const product = find(productId);
    let found: PriceObservation | undefined;
    for (const storeId of markets) {
      const observation = priceAt(product, storeId);
      if (observation && (!found || toCents(observation.price) < toCents(found.price))) found = observation;
    }
    return found;
  });
  const coverage = bestPrices.filter(Boolean).length;
  const pricePerItem = choice.kind === 'cheapest' || (!chosen && auto !== undefined && coverage > auto.availableCount);
  const cheapestAssignments = pricePerItem ? Object.fromEntries(lines.flatMap(({ productId }, index) => {
    const observation = bestPrices[index];
    return observation ? [[productId, observation.storeId]] : [];
  })) : undefined;
  const singleStore = chosenStore ?? auto?.storeId;
  const planStores = cheapestAssignments
    ? byItemCount([...new Set(Object.values(cheapestAssignments))], cheapestAssignments)
    : (planSplit?.storeIds ?? (singleStore ? [singleStore] : []));
  const useSplit = planSplit !== undefined || planStores.length > 1;
  const assignments = cheapestAssignments ?? planSplit?.assignments;

  const items: PlanItem[] = lines.map((line, index) => {
    const product = find(line.productId);
    const storeId = assignments ? assignments[line.productId] : planStores[0];
    const observation = priceAt(product, storeId);
    return {
      productId: line.productId,
      quantity: line.quantity,
      product,
      storeId: observation ? storeId : undefined,
      observation,
      lineTotal: observation ? toEuro(toCents(observation.price) * line.quantity) : undefined,
      elsewhere: observation ? undefined : bestPrices[index],
    };
  });

  const totalCents = items.reduce((sum, item) => sum + (item.observation ? toCents(item.observation.price) * item.quantity : 0), 0);
  const missingProductIds = items.filter((item) => !item.observation).map((item) => item.productId);
  const main = planStores[0];
  const next = useSplit || pricePerItem ? undefined : complete.find((item) => item.storeId !== main);
  const mainComplete = !useSplit && complete.some((item) => item.storeId === main);
  // Der Tipp nennt mit Plus drei Märkte, wenn sie sich lohnen, sonst wie bisher zwei.
  const threeTip = !useSplit && !pricePerItem && offeredThree && single ? offeredThree : undefined;
  return {
    mode: useSplit ? 'split' : 'store',
    choice: chosen ? choice : { kind: 'auto' },
    pricePerItem,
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
    splitTip: !useSplit && !pricePerItem && !threeTip && split && single && savingCents >= toCents(SPLIT_TIP_MIN) ? split : undefined,
    three: offeredThree,
    threeTip,
    threeTeaser: three && !options.threeMarkets ? { extraSaving: three.extraSaving } : undefined,
  };
}

const german: Translate = (key, values) => translate('de', key, values);

// Überschrift der Antwortkarte: „Am günstigsten“ nur, wenn der Plan alle Artikel abdeckt; sonst
// „Die meisten Artikel bei“. Gleich in web/src/listPlan.ts und ListPlan.headline (iPhone).
export function planHeadline(plan: ListPlan, t: Translate = german): string {
  if (plan.pricePerItem) return plan.storeIds.length > 1 ? t('basket.splitCount', { count: plan.storeIds.length }) : t('basket.bestItem');
  if (plan.mode === 'split') return plan.storeIds.length === 3 ? t('basket.splitThree') : t('basket.splitTwo');
  if (plan.choice.kind === 'store') return t('basket.chosenStore');
  return plan.complete ? t('basket.bestPlan') : t('basket.mostItems');
}

// Eine Alternative unter dem Ergebnis im Korb (UX v3, docs/UX_V3_EINFACH.md „Korb“): ein anderer Markt oder die
// Aufteilung auf zwei (mit Plus drei) Märkte. Tippen wählt sie für den Korb. Gleich wie ListAnswerCard.alternatives
// auf dem iPhone.
export type PlanAlternative = {
  key: string;
  storeIds: StoreId[];
  total: number;
  missingCount: number;
  // Nur bei der Aufteilung: Ersparnis gegenüber dem Plan.
  saving?: number;
  choice: PlanChoice;
};

// Höchstens zwei: zuerst der Spar-Tipp (zwei bzw. drei Märkte), dann die nächsten vollständigen Märkte nach Summe,
// danach Märkte mit Lücken. Märkte des Plans selbst stehen nicht darin.
export function planAlternatives(plan: ListPlan, limit = 2): PlanAlternative[] {
  const result: PlanAlternative[] = [];
  const tip = plan.threeTip ?? plan.splitTip;
  if (tip) {
    result.push({
      key: tip.storeIds.join('+'), storeIds: [...tip.storeIds], total: tip.total, missingCount: 0, saving: tip.saving,
      choice: { kind: plan.threeTip ? 'split3' : 'split' },
    });
  }
  for (const market of [...plan.completeMarkets, ...plan.partialMarkets]) {
    if (plan.storeIds.includes(market.storeId)) continue;
    result.push({
      key: market.storeId, storeIds: [market.storeId], total: market.total, missingCount: market.missingProductIds.length,
      choice: { kind: 'store', storeId: market.storeId },
    });
  }
  return result.slice(0, limit);
}

// Beschriftung der Summe bei Lücken: „Teilsumme (2 von 3 Artikeln)“; undefined, wenn alles einen Preis hat.
export function partialTotalLabel(plan: ListPlan, t: Translate = german): string | undefined {
  return plan.complete ? undefined : t('basket.partialTotal', { count: plan.pricedCount, total: plan.items.length });
}

// Artikel eines Plans nach Markt, in Einkaufsreihenfolge. Artikel ohne Preis gehören zu keinem Markt.
export function itemsByStore(plan: ListPlan): { storeId: StoreId; items: PlanItem[] }[] {
  return plan.storeIds.map((storeId) => ({
    storeId,
    items: plan.items.filter((item) => item.storeId === storeId),
  }));
}

// „Zuerst“, „Dann“ und ab drei Märkten „Zuletzt“ für den letzten Laden (Einkaufsmodus).
export function storeStep(index: number, count: number, t: Translate = german): string {
  return index === 0 ? t('shop.first') : count > 2 && index === count - 1 ? t('shop.last') : t('shop.next');
}

// Wie vollständig der Plan ist, in einfachen Worten: „Alle 4 Artikel“ oder
// „Für Bananen fehlt ein Preis“ (bei mehreren: „Für 2 Artikel fehlt ein Preis“).
export function coverageText(plan: ListPlan, nameOf: (productId: string) => string, t: Translate = german): string {
  const count = plan.items.length;
  if (plan.complete) return count === 1 ? t('basket.allOne') : t('basket.allMany', { count });
  const missing = plan.missingProductIds;
  const what = missing.length === 1 ? nameOf(missing[0]) : t('common.items', { count: missing.length });
  // Die Anzahl („2 von 3 Artikeln“) steht schon unter der Summe (partialTotalLabel), hier nur, was fehlt.
  return t('basket.noPriceFor', { name: what });
}
