import { chainForStoredId, chainRank, type ChainId } from "./chains";
import { buildSingleStorePlans, type CartLine, type ComparisonRow, type PriceWithStore, type StoreScope } from "./comparison";
import type { GroceryProduct } from "./data";
import type { StoreInfo } from "./stores";

// Ein Einkaufsplan für eine Liste, wie mobile/src/lib/list-plan.ts: in welchem Markt (oder welchen
// zwei Märkten) welcher Artikel zu welchem Preis gekauft wird. Korb, Marktvergleich, Einkaufsansicht
// und Startseite lesen alle diesen Plan, damit überall dieselben Preise und dieselbe Summe stehen.
// Ein Markt ist auf der Website eine Kette (ChainId). Summen sind Schätzungen aus Preisbeobachtungen
// (docs/LISTE_PLAN.md).

export type StoreId = ChainId;

// Wahl je Liste: automatisch der günstigste Markt, ein selbst gewählter Markt oder zwei Märkte.
export type PlanChoice = { kind: "auto" } | { kind: "store"; storeId: StoreId } | { kind: "split" };

// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026).
export const SPLIT_TIP_MIN = 1.5;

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

export type ListPlan = {
  mode: "store" | "split";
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

// Bestes Paar aus zwei Märkten, das alle Artikel abdeckt; je Artikel der günstigere Preis (bei
// gleichem Preis die Kette weiter vorn). Bei gleicher Summe gewinnt das erste Paar in Ketten-Reihenfolge.
export function bestTwoStoreSplit(lines: CartLine[], markets: MarketOption[]): SplitPlan | undefined {
  const ordered = [...markets].sort(byChain);
  let best: { plan: SplitPlan; cents: number } | undefined;
  for (let i = 0; i < ordered.length; i += 1) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const pair = [ordered[i], ordered[j]];
      let cents = 0;
      const assignments: Record<string, StoreId> = {};
      const complete = lines.every((line, index) => {
        const options = pair.filter((market) => rowCents(market.rows[index]) !== undefined);
        if (!options.length) return false;
        const cheapest = options.reduce((a, b) => (rowCents(a.rows[index])! <= rowCents(b.rows[index])! ? a : b));
        cents += rowCents(cheapest.rows[index])! * line.quantity;
        assignments[line.product.id] = cheapest.storeId;
        return true;
      });
      if (complete && (!best || cents < best.cents)) {
        best = { plan: { storeIds: [pair[0].storeId, pair[1].storeId], total: toEuro(cents), assignments }, cents };
      }
    }
  }
  return best?.plan;
}

export function planForList(lines: CartLine[], stores: StoreScope, choice: PlanChoice = { kind: "auto" }): ListPlan | undefined {
  if (!lines.length) return undefined;
  const { complete, partial } = marketOptions(lines, stores);
  const markets = [...complete, ...partial];
  const market = (storeId: StoreId | undefined) => markets.find((item) => item.storeId === storeId);
  const auto = complete[0] ?? partial[0];
  const single = complete[0];
  const rawSplit = bestTwoStoreSplit(lines, markets);
  const savingCents = rawSplit && single ? Math.max(0, toCents(single.total) - toCents(rawSplit.total)) : 0;
  // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
  // (oder es keinen Markt mit allen Artikeln gibt). Zwei Märkte: der mit mehr Artikeln zuerst.
  const countIn = (storeId: StoreId) => Object.values(rawSplit?.assignments ?? {}).filter((id) => id === storeId).length;
  const split = rawSplit && (!single || savingCents > 0)
    ? {
      ...rawSplit,
      storeIds: [...rawSplit.storeIds].sort((a, b) => countIn(b) - countIn(a) || chainRank(a) - chainRank(b)) as [StoreId, StoreId],
      saving: toEuro(savingCents)
    }
    : undefined;

  const chosenStore = choice.kind === "store" && market(choice.storeId) ? choice.storeId : undefined;
  const useSplit = choice.kind === "split" && split !== undefined;
  const chosen = useSplit || chosenStore !== undefined;
  const planStores: StoreId[] = useSplit && split ? split.storeIds : chosenStore ? [chosenStore] : auto ? [auto.storeId] : [];

  // Kein Preis im Plan-Markt: der günstigste Preis in einem anderen Markt der Auswahl, nur als Hinweis.
  const elsewhere = (index: number) => {
    let found: MarketOption | undefined;
    for (const option of [...markets].sort(byChain)) {
      const cents = rowCents(option.rows[index]);
      if (cents !== undefined && (!found || cents < rowCents(found.rows[index])!)) found = option;
    }
    return found?.rows[index].price;
  };

  const items: PlanItem[] = lines.map((line, index) => {
    const storeId = useSplit ? split?.assignments[line.product.id] : planStores[0];
    const observation = market(storeId)?.rows[index]?.price;
    return {
      productId: line.product.id,
      quantity: line.quantity,
      product: line.product,
      storeId: observation ? storeId : undefined,
      observation,
      lineTotal: observation ? toEuro(toCents(observation.price) * line.quantity) : undefined,
      elsewhere: observation ? undefined : elsewhere(index)
    };
  });

  const totalCents = items.reduce((sum, item) => sum + (item.observation ? toCents(item.observation.price) * item.quantity : 0), 0);
  const missingProductIds = items.filter((item) => !item.observation).map((item) => item.productId);
  const main = planStores[0];
  const next = useSplit ? undefined : complete.find((item) => item.storeId !== main);
  const mainComplete = !useSplit && complete.some((item) => item.storeId === main);
  return {
    mode: useSplit ? "split" : "store",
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
    splitTip: !useSplit && split && single && savingCents >= toCents(SPLIT_TIP_MIN) ? split : undefined
  };
}

// Überschrift der Antwortkarte (X4): „Am günstigsten“ nur, wenn der Plan alle Artikel abdeckt; sonst
// „Die meisten Artikel bei“. Gleich in mobile/src/lib/list-plan.ts und ListPlan.headline (iPhone).
export function planHeadline(plan: ListPlan): string {
  if (plan.mode === "split") return "Auf zwei Märkte aufgeteilt";
  if (plan.chosen) return "Dein gewählter Markt";
  return plan.complete ? "Am günstigsten" : "Die meisten Artikel bei";
}

// Beschriftung der Summe bei Lücken: „Teilsumme (2 von 3 Artikeln)“; undefined, wenn alles einen Preis hat.
export function partialTotalLabel(plan: ListPlan): string | undefined {
  return plan.complete ? undefined : `Teilsumme (${plan.pricedCount} von ${plan.items.length} Artikeln)`;
}

// Artikel eines Plans nach Markt, in Einkaufsreihenfolge (Einkaufsansicht mit zwei Märkten).
// Artikel ohne Preis hängen am ersten Markt, damit nichts verloren geht.
export function itemsByStore(plan: ListPlan): { storeId: StoreId; items: PlanItem[] }[] {
  return plan.storeIds.map((storeId, index) => ({
    storeId,
    items: plan.items.filter((item) => item.storeId === storeId || (index === 0 && !item.storeId))
  }));
}

// Wie vollständig der Plan ist, in einfachen Worten: „Alle 4 Artikel“ oder
// „3 von 4 · für Bananen fehlt ein Preis“ (bei mehreren: „… für 2 Artikel fehlt ein Preis“).
export function coverageText(plan: ListPlan, nameOf: (productId: string) => string): string {
  const count = plan.items.length;
  if (plan.complete) return count === 1 ? "Für deinen Artikel" : `Alle ${count} Artikel`;
  const missing = plan.missingProductIds;
  const what = missing.length === 1 ? nameOf(missing[0]) : `${missing.length} Artikel`;
  return `${plan.pricedCount} von ${count} · für ${what} fehlt ein Preis`;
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
      if (choice?.kind === "split") return [[key, { kind: "split" }]];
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
