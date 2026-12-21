import { numberMessage, translator } from "./locales/messages";
import type { Language } from "./locales/preferences";
import { chainForStoredId, chainRank, type ChainId } from "./chains";
import { buildSingleStorePlans, type CartLine, type ComparisonRow, type PriceWithStore, type StoreScope } from "./comparison";
import type { GroceryProduct } from "./data";
import type { StoreInfo } from "./stores";

// Ein Einkaufsplan für eine Liste, wie mobile/src/lib/list-plan.ts: in welchem Markt welcher Artikel
// zu welchem Preis gekauft wird. Korb, Marktvergleich, Einkaufsansicht
// und Startseite lesen alle diesen Plan, damit überall dieselben Preise und dieselbe Summe stehen.
// Ein Markt ist auf der Website eine Kette (ChainId). Summen sind Schätzungen aus Preisbeobachtungen
// (docs/LISTE_PLAN.md).

export type StoreId = ChainId;

// Wahl je Liste: automatisch, ein Laden, günstigster Preis je Artikel, konkreter Markt
// oder die bestehende Aufteilung auf zwei bzw. drei Märkte (drei mit Korblo Plus).
export type PlanChoice = { kind: "auto" | "single" | "cheapest" | "split" | "split3" } | { kind: "store"; storeId: StoreId };

// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026). Drei Märkte
// müssen mindestens so viel günstiger sein als die beste Lösung mit weniger Märkten.
export const SPLIT_TIP_MIN = 1.5;

export type PlanOptions = {
  // Korblo Plus: Aufteilen auf drei Märkte (kostenlos zwei, docs/MONETARISIERUNG.md).
  threeMarkets?: boolean;
};

export type PlanItem = {
  productId: string;
  quantity: number;
  product: GroceryProduct;
  // Markt des Artikels im Plan (fehlt, wenn es dort keinen Preis gibt).
  storeId?: StoreId;
  observation?: PriceWithStore;
  lineTotal?: number;
  // Kein Preis im Plan-Markt: günstigster Preis in einem anderen Markt, nur als Hinweis.
  elsewhere?: PriceWithStore;
};

export type MarketOption = {
  storeId: StoreId;
  // Nächste Filiale im Umkreis (ohne Standort unbekannt)
  store?: StoreInfo;
  total: number;
  availableCount: number;
  missingProductIds: string[];
  complete: boolean;
  // Je Zeile der Liste der Preis in diesem Markt (gleiche Reihenfolge wie die Zeilen).
  rows: ComparisonRow[];
};

export type SplitPlan = {
  storeIds: [StoreId, StoreId];
  total: number;
  assignments: Record<string, StoreId>;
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

export type ListPlan = {
  mode: "store" | "split";
  // Tatsächlich zugeordnete oder bewusst gewählte Märkte, in Einkaufsreihenfolge.
  storeIds: StoreId[];
  strategy: "single" | "store" | "cheapest" | "split" | "split3";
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

// Gleiche Rechnung wie Android und iPhone (docs/LISTE_PLAN.md, „Eine Rechnung auf allen Geräten“):
// jeder Preis in ganzen Cent, Zeile = Cent × Menge, Summen in Cent. Bei Gleichstand entscheidet die
// Reihenfolge der Ketten in data/chains.json. Geprüft mit data/fixtures/list-plan-cases.json.
export const toCents = (euro: number) => Math.round(euro * 100);
const toEuro = (cents: number) => cents / 100;

const rowCents = (row: ComparisonRow | undefined) => (row?.price ? toCents(row.price.price) : undefined);
const byChain = (a: { storeId: StoreId }, b: { storeId: StoreId }) => chainRank(a.storeId) - chainRank(b.storeId);
const byTotal = (a: MarketOption, b: MarketOption) => toCents(a.total) - toCents(b.total) || byChain(a, b);

// Märkte ordnen: vollständige nach Summe, dann unvollständige nach Anzahl Preise und Summe.
// Märkte ganz ohne Preise fallen weg. Märkte sind die Standardketten (im Umkreis, wenn ein Standort gewählt ist).
export function marketOptions(lines: CartLine[], stores: StoreScope): { complete: MarketOption[]; partial: MarketOption[] } {
  const options = buildSingleStorePlans(lines, stores).flatMap<MarketOption>((plan) =>
    plan.chainId && plan.availableCount
      ? [{
        storeId: plan.chainId,
        store: plan.store,
        total: toEuro(plan.rows.reduce((sum, row) => sum + (rowCents(row) ?? 0) * row.quantity, 0)),
        availableCount: plan.availableCount,
        missingProductIds: plan.rows.filter((row) => !row.price).map((row) => row.product.id),
        complete: plan.complete,
        rows: plan.rows
      }]
      : []
  );
  return {
    complete: options.filter((item) => item.complete).sort(byTotal),
    partial: options
      .filter((item) => !item.complete)
      .sort((a, b) => b.availableCount - a.availableCount || byTotal(a, b))
  };
}

// Alle Gruppen aus `size` Märkten in Ketten-Reihenfolge (Lidl+Rewe vor Lidl+Edeka vor Rewe+Edeka).
function groups<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, index) => groups(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

// Beste Gruppe aus `size` Märkten, die alle Artikel abdeckt; je Artikel der günstigste Preis der Gruppe (bei
// gleichem Preis die Kette weiter vorn). Bei gleicher Summe gewinnt die erste Gruppe in Ketten-Reihenfolge.
function bestStoreGroup(lines: CartLine[], markets: MarketOption[], size: number) {
  let best: { storeIds: StoreId[]; cents: number; assignments: Record<string, StoreId> } | undefined;
  for (const group of groups([...markets].sort(byChain), size)) {
    let cents = 0;
    const assignments: Record<string, StoreId> = {};
    const complete = lines.every((line, index) => {
      const options = group.filter((market) => rowCents(market.rows[index]) !== undefined);
      if (!options.length) return false;
      const cheapest = options.reduce((a, b) => (rowCents(a.rows[index])! <= rowCents(b.rows[index])! ? a : b));
      cents += rowCents(cheapest.rows[index])! * line.quantity;
      assignments[line.product.id] = cheapest.storeId;
      return true;
    });
    if (complete && (!best || cents < best.cents)) best = { storeIds: group.map((market) => market.storeId), cents, assignments };
  }
  return best;
}

// Einkaufsreihenfolge einer Aufteilung: der Markt mit mehr Artikeln zuerst (gleich: Kette weiter vorn).
function byItemCount(storeIds: StoreId[], assignments: Record<string, StoreId>): StoreId[] {
  const countIn = (storeId: StoreId) => Object.values(assignments).filter((id) => id === storeId).length;
  return [...storeIds].sort((a, b) => countIn(b) - countIn(a) || chainRank(a) - chainRank(b));
}

// Bestes Paar aus zwei Märkten, das alle Artikel abdeckt; je Artikel der günstigere Preis (bei
// gleichem Preis die Kette weiter vorn). Bei gleicher Summe gewinnt das erste Paar in Ketten-Reihenfolge.
export function bestTwoStoreSplit(lines: CartLine[], markets: MarketOption[]): SplitPlan | undefined {
  const best = bestStoreGroup(lines, markets, 2);
  return best && { storeIds: [best.storeIds[0], best.storeIds[1]], total: toEuro(best.cents), assignments: best.assignments };
}

export function planForList(
  lines: CartLine[], stores: StoreScope, choice: PlanChoice = { kind: "auto" }, options: PlanOptions = {}
): ListPlan | undefined {
  if (!lines.length) return undefined;
  const { complete, partial } = marketOptions(lines, stores);
  const markets = [...complete, ...partial];
  const market = (storeId: StoreId | undefined) => markets.find((item) => item.storeId === storeId);
  const single = complete[0];
  const bestSingle = single ?? partial[0];
  const rawSplit = bestTwoStoreSplit(lines, markets);
  const savingCents = rawSplit && single ? Math.max(0, toCents(single.total) - toCents(rawSplit.total)) : 0;
  // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
  // (oder es keinen Markt mit allen Artikeln gibt). Zwei Märkte: der mit mehr Artikeln zuerst.
  const split = rawSplit && (!single || savingCents > 0)
    ? { ...rawSplit, storeIds: byItemCount(rawSplit.storeIds, rawSplit.assignments) as [StoreId, StoreId], saving: toEuro(savingCents) }
    : undefined;

  // Drei Märkte (Regel 6a): nur wenn sie alles abdecken und mindestens SPLIT_TIP_MIN günstiger sind als die
  // beste Lösung mit weniger Märkten (zwei Märkte, sonst einer); deckt keine solche alles ab, reicht das Abdecken.
  const rawThree = bestStoreGroup(lines, markets, 3);
  const fewerCents = rawSplit ? toCents(rawSplit.total) : single ? toCents(single.total) : undefined;
  const qualifies = rawThree && (fewerCents === undefined || fewerCents - rawThree.cents >= toCents(SPLIT_TIP_MIN));
  const three: ThreeSplitPlan | undefined = rawThree && qualifies
    ? {
      storeIds: byItemCount(rawThree.storeIds, rawThree.assignments) as [StoreId, StoreId, StoreId],
      total: toEuro(rawThree.cents),
      assignments: rawThree.assignments,
      saving: single ? toEuro(Math.max(0, toCents(single.total) - rawThree.cents)) : 0,
      extraSaving: fewerCents === undefined ? 0 : toEuro(fewerCents - rawThree.cents)
    }
    : undefined;
  // Drei Märkte nur mit Plus; ohne Plus (oder wenn Plus endet) fällt die Wahl auf automatisch zurück.
  const offeredThree = options.threeMarkets ? three : undefined;

  const chosenStore = choice.kind === "store" && market(choice.storeId) ? choice.storeId : undefined;
  const fixedSplit = choice.kind === "split3" ? offeredThree : choice.kind === "split" ? split : undefined;
  const marketsInChainOrder = [...markets].sort(byChain);
  const cheapestByLine = lines.map((_, index) => {
    let found: MarketOption | undefined;
    let bestCents = Infinity;
    for (const option of marketsInChainOrder) {
      const cents = rowCents(option.rows[index]);
      if (cents === undefined || cents >= bestCents) continue;
      bestCents = cents;
      found = option;
    }
    return found;
  });
  const coverage = cheapestByLine.filter(Boolean).length;
  const defaultCombination = !single && coverage > (bestSingle?.availableCount ?? 0);
  const useCheapest = choice.kind === "cheapest" || (
    choice.kind !== "single" && !chosenStore && !fixedSplit && defaultCombination
  );
  const selectedSingle = chosenStore ?? bestSingle?.storeId;
  const selectedSplit = fixedSplit ? (choice.kind === "split3" ? "split3" : "split") : undefined;
  const strategy = useCheapest ? "cheapest" : selectedSplit ?? (chosenStore ? "store" : "single");
  const chosen = Boolean(fixedSplit || chosenStore) || choice.kind === "single" || choice.kind === "cheapest";

  const items: PlanItem[] = lines.map((line, index) => {
    const cheapest = cheapestByLine[index];
    const storeId = useCheapest ? cheapest?.storeId : fixedSplit
      ? fixedSplit.assignments[line.product.id] : selectedSingle;
    const observation = market(storeId)?.rows[index]?.price;
    return {
      productId: line.product.id,
      quantity: line.quantity,
      product: line.product,
      storeId: observation ? storeId : undefined,
      observation,
      lineTotal: observation ? toEuro(toCents(observation.price) * line.quantity) : undefined,
      elsewhere: observation ? undefined : cheapest?.rows[index].price
    };
  });

  let planStores: StoreId[] = fixedSplit?.storeIds ?? (selectedSingle ? [selectedSingle] : []);
  if (useCheapest) {
    const assignments = Object.fromEntries(items.flatMap<[string, StoreId]>((item) => item.storeId ? [[item.productId, item.storeId]] : []));
    planStores = byItemCount([...new Set(Object.values(assignments))], assignments);
  }
  const useSplit = Boolean(fixedSplit) || (useCheapest && planStores.length > 1);
  const singleStoreMode = strategy === "single" || strategy === "store";
  const totalCents = items.reduce((sum, item) => sum + (item.observation ? toCents(item.observation.price) * item.quantity : 0), 0);
  const missingProductIds = items.filter((item) => !item.observation).map((item) => item.productId);
  const main = planStores[0];
  const next = singleStoreMode ? complete.find((item) => item.storeId !== main) : undefined;
  const mainComplete = singleStoreMode && complete.some((item) => item.storeId === main);
  // Der Tipp nennt mit Plus drei Märkte, wenn sie sich lohnen, sonst wie bisher zwei.
  const threeTip = singleStoreMode && offeredThree && single ? offeredThree : undefined;
  return {
    mode: useSplit ? "split" : "store",
    storeIds: planStores,
    strategy,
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
    splitTip: singleStoreMode && !threeTip && split && single && savingCents >= toCents(SPLIT_TIP_MIN) ? split : undefined,
    three: offeredThree,
    threeTip,
    threeTeaser: three && !options.threeMarkets ? { extraSaving: three.extraSaving } : undefined
  };
}

// Überschrift der Antwortkarte (X4): „Am günstigsten“ nur, wenn der Plan alle Artikel abdeckt; sonst
// „Die meisten Artikel bei“. Gleich in mobile/src/lib/list-plan.ts und ListPlan.headline (iPhone).
export function planHeadline(plan: ListPlan, language: Language = "de"): string {
  const t = translator(language);
  if (plan.strategy === "cheapest") {
    return plan.storeIds.length > 1 ? t("basket.plan.split", { count: plan.storeIds.length }) : t("basket.plan.cheapest");
  }
  if (plan.mode === "split") return plan.storeIds.length === 3 ? t("basket.plan.split.three") : t("basket.plan.split.two");
  if (plan.strategy === "store") return t("basket.plan.selected");
  return t(plan.complete ? "basket.plan.best" : "basket.plan.partial.here");
}

// Beschriftung der Summe bei Lücken: „Teilsumme (2 von 3 Artikeln)“; undefined, wenn alles einen Preis hat.
export function partialTotalLabel(plan: ListPlan): string | undefined {
  return plan.complete ? undefined : `Teilsumme (${plan.pricedCount} von ${plan.items.length} Artikeln)`;
}

// Artikel eines Plans nach Markt, in Einkaufsreihenfolge. Beim günstigsten Preis je Artikel
// bleiben Zeilen ohne Preis außerhalb der Marktgruppen.
export function itemsByStore(plan: ListPlan): { storeId: StoreId; items: PlanItem[] }[] {
  return plan.storeIds.map((storeId, index) => ({
    storeId,
    items: plan.items.filter((item) => item.storeId === storeId || (plan.strategy !== "cheapest" && index === 0 && !item.storeId))
  }));
}

// Wie vollständig der Plan ist, in einfachen Worten: „Alle 4 Artikel“ oder
// „3 von 4 · für Bananen fehlt ein Preis“ (bei mehreren: „… für 2 Artikel fehlt ein Preis“).
export function coverageText(plan: ListPlan, nameOf: (productId: string) => string, language: Language = "de"): string {
  const t = translator(language);
  const count = plan.items.length;
  if (plan.complete) return count === 1 ? t("basket.plan.all.single") : t("basket.plan.all.other", { count });
  const missing = plan.missingProductIds;
  const what = missing.length === 1 ? nameOf(missing[0]) : numberMessage(t, "basket.items.one", "basket.items.other", missing.length);
  return t("basket.plan.coverage", { priced: plan.pricedCount, total: count, missing: what });
}

// Gespeicherte Marktwahl je Liste (Schlüssel: Listen-ID oder „browser“ für den Korb ohne Konto).
// „Automatisch“ wird nicht gespeichert.
export const PLAN_CHOICES_STORAGE_KEY = "preisfuchs-plan-choices-v1";
export type PlanChoices = Record<string, PlanChoice>;

export function parsePlanChoices(raw: string | null): PlanChoices {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object") return {};
    return Object.fromEntries(Object.entries(value).flatMap(([key, entry]): [string, PlanChoice][] => {
      const choice = entry as { kind?: unknown; storeId?: unknown };
      if (choice?.kind === "single" || choice?.kind === "cheapest") return [[key, { kind: choice.kind }]];
      if (choice?.kind === "split") return [[key, { kind: "split" }]];
      // Drei Märkte bleiben gespeichert; ohne Plus rechnet der Plan automatisch.
      if (choice?.kind === "split3") return [[key, { kind: "split3" }]];
      // Ältere Kennungen (`netto_dansk`, `aldi_sued`) führen zur selben Kette.
      const storeId = choice?.kind === "store" ? chainForStoredId(choice.storeId) : undefined;
      if (storeId) return [[key, { kind: "store", storeId }]];
      return [];
    }));
  } catch {
    return {};
  }
}

export function withPlanChoice(choices: PlanChoices, listKey: string, choice: PlanChoice): PlanChoices {
  const next = { ...choices };
  if (choice.kind === "auto") delete next[listKey];
  else next[listKey] = choice;
  return next;
}

export function loadPlanChoices(): PlanChoices {
  try {
    return parsePlanChoices(window.localStorage.getItem(PLAN_CHOICES_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function savePlanChoices(choices: PlanChoices) {
  try {
    window.localStorage.setItem(PLAN_CHOICES_STORAGE_KEY, JSON.stringify(choices));
  } catch {
    // nur Komfort
  }
}
