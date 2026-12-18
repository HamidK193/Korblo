import { describe, expect, it } from "vitest";
import fixture from "../../data/fixtures/list-plan-cases.json";
import type { GroceryProduct, PriceObservation } from "./data";
import { chainName, chainForRetailer, type ChainId } from "./chains";
import { buildCartLines, type StoreScope } from "./comparison";
import {
  coverageText,
  itemsByStore,
  parsePlanChoices,
  partialTotalLabel,
  planForList,
  planHeadline,
  SPLIT_TIP_MIN,
  toCents,
  withPlanChoice,
  type ListPlan,
  type MarketOption,
  type PlanChoice
} from "./listPlan";

// Wie mobile/__tests__/list-plan.test.ts, mit Ketten als Märkten.
function item(id: string, prices: [string, number][]): GroceryProduct {
  return {
    id,
    name: id.toUpperCase(),
    category: "Kochen & Backen",
    packageSize: "1 kg",
    symbolName: "cart",
    prices: prices.map(([retailer, price]): PriceObservation => ({
      id: `${id}-${retailer}`,
      retailer,
      storeLocation: "",
      price,
      observedAt: "2026-12-05",
      source: "Test",
      sourceDetail: "Test",
      confidence: 1
    }))
  };
}
const nameOf = (id: string) => id.toUpperCase();
const linesFor = (cart: Record<string, number>, products: GroceryProduct[]) => buildCartLines(cart, products, null);

describe("planForList", () => {
  const products = [
    item("a", [["Lidl", 1], ["Rewe", 2], ["Aldi Süd", 0.5]]),
    item("b", [["Lidl", 3], ["Rewe", 0.5]])
  ];
  const lines = linesFor({ a: 2, b: 1 }, products);

  it("picks the cheapest market that has every item; an incomplete cheaper market never wins", () => {
    const plan = planForList(lines, null)!;
    // Aldi ist billiger (1,00 €), hat aber b nicht.
    expect(plan.storeIds).toEqual(["rewe"]);
    expect(plan.total).toBe(4.5);
    expect(plan.complete).toBe(true);
    expect(plan.chosen).toBe(false);
    expect(plan.completeMarkets.map((market) => market.storeId)).toEqual(["rewe", "lidl"]);
    expect(plan.partialMarkets.map((market) => market.storeId)).toEqual(["aldi"]);
    expect(plan.runnerUp).toEqual({ storeId: "lidl", difference: 0.5 });
  });

  it("uses one price per item, and the line totals add up to the plan total", () => {
    const plan = planForList(lines, null)!;
    expect(plan.items.map((entry) => [entry.productId, entry.storeId, entry.lineTotal])).toEqual([["a", "rewe", 4], ["b", "rewe", 0.5]]);
    expect(plan.items.reduce((sum, entry) => sum + (entry.lineTotal ?? 0), 0)).toBe(plan.total);
  });

  it("suggests two markets only from SPLIT_TIP_MIN saving, and a split plan uses its assignments", () => {
    const plan = planForList(lines, null)!;
    // Aldi a (2 × 0,50) + Rewe b (0,50) = 1,50 € statt 4,50 €.
    expect(plan.split).toMatchObject({ total: 1.5, saving: 3 });
    expect(plan.splitTip?.saving).toBeGreaterThanOrEqual(SPLIT_TIP_MIN);
    const split = planForList(lines, null, { kind: "split" })!;
    expect(split.mode).toBe("split");
    expect(split.total).toBe(1.5);
    expect(split.splitTip).toBeUndefined();
    // Gleich viele Artikel je Markt: zuerst die Kette weiter vorn in data/chains.json.
    expect(itemsByStore(split).map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([["aldi", ["a"]], ["rewe", ["b"]]]);

    const small = [item("a", [["Lidl", 1], ["Rewe", 1.2]]), item("b", [["Lidl", 1.2], ["Rewe", 1]])];
    const close = planForList(linesFor({ a: 2, b: 1 }, small), null)!;
    expect(close.split?.saving).toBeLessThan(SPLIT_TIP_MIN);
    expect(close.splitTip).toBeUndefined();
  });

  it("keeps a chosen market; an unknown one falls back to automatic", () => {
    const chosen = planForList(lines, null, { kind: "store", storeId: "lidl" })!;
    expect(chosen.storeIds).toEqual(["lidl"]);
    expect(chosen.chosen).toBe(true);
    expect(chosen.total).toBe(5);
    expect(chosen.runnerUp).toEqual({ storeId: "rewe", difference: -0.5 });
    expect(planForList(lines, null, { kind: "store", storeId: "penny" })!.storeIds).toEqual(["rewe"]);
  });

  it("names what is missing in a chosen incomplete market and points elsewhere", () => {
    const plan = planForList(lines, null, { kind: "store", storeId: "aldi" })!;
    expect(plan.complete).toBe(false);
    expect(plan.missingProductIds).toEqual(["b"]);
    expect(plan.items[1].elsewhere).toMatchObject({ chainId: "rewe", price: 0.5 });
    expect(coverageText(plan, nameOf)).toBe("1 von 2 · für B fehlt ein Preis");
    expect(plan.runnerUp).toBeUndefined();
  });

  it("automatically combines stores when a single store has fewer observed prices", () => {
    const sparse = [item("a", [["Lidl", 1]]), item("b", [["Rewe", 1]]), item("c", [["Rewe", 1]])];
    const sparseLines = linesFor({ a: 2, b: 1, c: 1 }, sparse);
    const plan = planForList(sparseLines, null)!;
    expect(plan.storeIds).toEqual(["rewe", "lidl"]);
    expect(coverageText(plan, nameOf)).toBe("Alle 3 Artikel");
    expect(planHeadline(plan)).toBe("Auf 2 Läden aufgeteilt");
    expect(plan.splitTip).toBeUndefined();
    const single = planForList(sparseLines, null, { kind: "single" })!;
    expect(single.storeIds).toEqual(["rewe"]);
    expect(coverageText(single, nameOf)).toBe("2 von 3 · für A fehlt ein Preis");
    expect(planForList([], null)).toBeUndefined();
    expect(coverageText(planForList(lines, null)!, nameOf)).toBe("Alle 2 Artikel");
  });

  it("finds the cheapest price across four stores, respects the scope and leaves unpriced items unassigned", () => {
    const spread = [
      item("a", [["Lidl", 0.79], ["Edeka", 0.79], ["Penny", 0.55]]),
      item("b", [["Rewe", 1.89]]),
      item("c", [["Netto", 1.49]]),
      item("d", [["Kaufland", 13.99]]),
      item("e", [["Penny", 0.25]])
    ];
    const near = storesNear(["Lidl", "Edeka", "Rewe", "Netto", "Kaufland"]);
    const lines = buildCartLines({ a: 2, b: 1, c: 1, d: 1, e: 1 }, spread, near);
    const plan = planForList(lines, near, { kind: "cheapest" })!;
    expect(plan.total).toBe(18.95);
    expect(plan.items.map((row) => row.storeId)).toEqual(["lidl", "rewe", "netto", "kaufland", undefined]);
    expect(itemsByStore(plan).flatMap(({ items }) => items.map((row) => row.productId)).sort()).toEqual(["a", "b", "c", "d"]);
    expect(plan.missingProductIds).toEqual(["e"]);
    expect(planHeadline(plan)).toBe("Auf 4 Läden aufgeteilt");
  });

  it("Netto: the plan row is the cheapest Netto observation in the radius, with its own name and date", () => {
    const both = [item("n", [["Netto (Stavenhagen)", 0.79], ["Netto Marken-Discount", 0.99]])];
    const near = storesNear(["Netto Marken-Discount"]);
    const plan = planForList(buildCartLines({ n: 1 }, both, near), near)!;
    expect(plan.storeIds).toEqual(["netto"]);
    expect(plan.items[0].observation).toMatchObject({ id: "n-Netto Marken-Discount", price: 0.99 });
    const nationwide = planForList(linesFor({ n: 1 }, both), null)!;
    expect(nationwide.items[0].observation).toMatchObject({ id: "n-Netto (Stavenhagen)", price: 0.79 });
  });

  it("three markets only with Plus: grouped by store, more items first; without Plus only the teaser", () => {
    const spread = [
      item("a", [["Lidl", 0.79], ["Rewe", 1.59], ["Edeka", 1.49]]),
      item("b", [["Lidl", 2.79], ["Rewe", 0.89], ["Edeka", 2.49]]),
      item("c", [["Lidl", 3.49], ["Rewe", 3.59], ["Edeka", 1.79]]),
      item("d", [["Lidl", 1.09], ["Rewe", 1.99], ["Edeka", 1.79]])
    ];
    const cart = linesFor({ a: 2, b: 1, c: 1, d: 1 }, spread);
    const plus = planForList(cart, null, { kind: "split3" }, { threeMarkets: true })!;
    expect(planHeadline(plus)).toBe("Auf drei Märkte aufgeteilt");
    expect(itemsByStore(plus).map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([["lidl", ["a", "d"]], ["rewe", ["b"]], ["edeka", ["c"]]]);
    expect(plus.items.reduce((sum, entry) => sum + (entry.lineTotal ?? 0), 0)).toBeCloseTo(plus.total, 10);
    expect(plus.threeTip).toBeUndefined();

    const tipped = planForList(cart, null, { kind: "auto" }, { threeMarkets: true })!;
    expect(tipped.threeTip?.storeIds).toEqual(["lidl", "rewe", "edeka"]);
    expect(tipped.splitTip).toBeUndefined();

    const free = planForList(cart, null, { kind: "split3" })!;
    expect(free.mode).toBe("store");
    expect(free.three).toBeUndefined();
    expect(free.threeTeaser).toEqual({ extraSaving: 1.6 });
    expect(free.splitTip?.storeIds).toEqual(["lidl", "edeka"]);
  });

  it("counts rows, not packages", () => {
    const plan = planForList(lines, null)!;
    expect(plan.items).toHaveLength(2);
    expect(plan.items.reduce((sum, entry) => sum + entry.quantity, 0)).toBe(3);
  });
});

describe("Marktwahl je Korb", () => {
  it("stores a choice per list and forgets automatic", () => {
    const choices = withPlanChoice({}, "list-1", { kind: "store", storeId: "lidl" });
    const both = withPlanChoice(choices, "browser", { kind: "split" });
    expect(parsePlanChoices(JSON.stringify(both))).toEqual({ "list-1": { kind: "store", storeId: "lidl" }, browser: { kind: "split" } });
    expect(withPlanChoice(both, "list-1", { kind: "auto" })).toEqual({ browser: { kind: "split" } });
  });

  it("keeps a stored three-market choice (the plan falls back without Plus)", () => {
    const stored = withPlanChoice({}, "list-1", { kind: "split3" });
    expect(parsePlanChoices(JSON.stringify(stored))).toEqual({ "list-1": { kind: "split3" } });
  });

  it("round trips a per-basket single-store or cheapest preference", () => {
    const stored = { saved: { kind: "single" }, copy: { kind: "cheapest" } };
    expect(parsePlanChoices(JSON.stringify(stored))).toEqual(stored);
  });

  it("maps a stored company id to its chain (netto_dansk → netto)", () => {
    expect(parsePlanChoices(JSON.stringify({ a: { kind: "store", storeId: "netto_dansk" }, b: { kind: "store", storeId: "netto" } })))
      .toEqual({ a: { kind: "store", storeId: "netto" }, b: { kind: "store", storeId: "netto" } });
  });

  it("ignores broken or unknown entries", () => {
    expect(parsePlanChoices("{kaputt")).toEqual({});
    expect(parsePlanChoices(JSON.stringify({ a: { kind: "store", storeId: "unbekannt" }, b: null }))).toEqual({});
  });
});

// Gemeinsame Fälle für Web, Android (mobile/__tests__/list-plan.test.ts) und iPhone (ListPlanCasesTests.swift).
type PlanCase = {
  name: string;
  // Korblo Plus aktiv (fehlt = false): nur dann gibt es drei Märkte.
  plus?: boolean;
  items: { id: string; quantity: number; offers: { retailer: string; price: number }[] }[];
  nearbyStores: string[] | null;
  choice: { kind: "auto" | "single" | "cheapest" | "split" | "split3" } | { kind: "store"; store: string };
  expected: Record<string, unknown>;
};

// Felder zu drei Märkten fehlen in älteren Fällen: dann null, false, null.
const withThreeDefaults = (expected: Record<string, unknown>) => ({ three: null, threeTip: false, threeTeaserCents: null, ...expected });

// Filialen im Umkreis mit dem Händlernamen aus Supabase (retailers.name), wie loadNearbyStores sie liefert.
function storesNear(retailers: string[] | null): StoreScope {
  return retailers?.map((retailer, index) => {
    const chainId = chainForRetailer(retailer);
    return {
      id: `test-${index}`, retailer, name: chainId ? chainName(chainId) : retailer, address: "", openingHours: "", lat: 0, lon: 0, distanceKm: index + 1
    };
  }) ?? null;
}

function planChoice(choice: PlanCase["choice"]): PlanChoice {
  return "store" in choice ? { kind: "store", storeId: choice.store as ChainId } : { kind: choice.kind };
}

const markets = (options: MarketOption[]) =>
  options.map((market) => ({ store: market.storeId, totalCents: toCents(market.total), count: market.availableCount }));

function summary(plan: ListPlan) {
  return {
    stores: plan.storeIds,
    mode: plan.mode,
    chosen: plan.chosen,
    totalCents: toCents(plan.total),
    pricedCount: plan.pricedCount,
    complete: plan.complete,
    headline: planHeadline(plan),
    partialTotalLabel: partialTotalLabel(plan) ?? null,
    lines: plan.items.map((entry) => ({
      item: entry.productId,
      store: entry.storeId ?? null,
      lineCents: entry.lineTotal === undefined ? null : toCents(entry.lineTotal),
      elsewhere: entry.elsewhere ? { store: entry.elsewhere.chainId, priceCents: toCents(entry.elsewhere.price) } : null
    })),
    completeMarkets: markets(plan.completeMarkets),
    partialMarkets: markets(plan.partialMarkets),
    split: plan.split ? { stores: plan.split.storeIds, totalCents: toCents(plan.split.total), savingCents: toCents(plan.split.saving) } : null,
    splitTip: plan.splitTip !== undefined,
    runnerUp: plan.runnerUp ? { store: plan.runnerUp.storeId, differenceCents: toCents(plan.runnerUp.difference) } : null,
    three: plan.three
      ? { stores: plan.three.storeIds, totalCents: toCents(plan.three.total), savingCents: toCents(plan.three.saving), extraSavingCents: toCents(plan.three.extraSaving) }
      : null,
    threeTip: plan.threeTip !== undefined,
    threeTeaserCents: plan.threeTeaser ? toCents(plan.threeTeaser.extraSaving) : null
  };
}

describe("data/fixtures/list-plan-cases.json", () => {
  it.each((fixture.cases as PlanCase[]).map((entry) => [entry.name, entry] as const))("%s", (_name, entry) => {
    const products = entry.items.map((line) => item(line.id, line.offers.map((offer) => [offer.retailer, offer.price])));
    const stores = storesNear(entry.nearbyStores);
    const cart = Object.fromEntries(entry.items.map((line) => [line.id, line.quantity]));
    const plan = planForList(buildCartLines(cart, products, stores), stores, planChoice(entry.choice), { threeMarkets: entry.plus ?? false });
    expect(plan && summary(plan)).toEqual(withThreeDefaults(entry.expected));
  });
});
