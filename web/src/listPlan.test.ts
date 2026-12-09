import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import { buildCartLines } from "./comparison";
import {
  coverageText,
  itemsByStore,
  parsePlanChoices,
  planForList,
  SPLIT_TIP_MIN,
  withPlanChoice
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
    expect(itemsByStore(split).map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([["rewe", ["b"]], ["aldi", ["a"]]]);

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

  it("lets the market with most items win when none has everything, without a split tip", () => {
    const sparse = [item("a", [["Lidl", 1]]), item("b", [["Rewe", 1]]), item("c", [["Rewe", 1]])];
    const plan = planForList(linesFor({ a: 2, b: 1, c: 1 }, sparse), null)!;
    expect(plan.storeIds).toEqual(["rewe"]);
    expect(coverageText(plan, nameOf)).toBe("2 von 3 · für A fehlt ein Preis");
    expect(plan.splitTip).toBeUndefined();
    expect(planForList([], null)).toBeUndefined();
    expect(coverageText(planForList(lines, null)!, nameOf)).toBe("Alle 2 Artikel");
  });

  it("counts rows, not packages", () => {
    const plan = planForList(lines, null)!;
    expect(plan.items).toHaveLength(2);
    expect(plan.items.reduce((sum, entry) => sum + entry.quantity, 0)).toBe(3);
  });
});

describe("Marktwahl je Liste", () => {
  it("stores a choice per list and forgets automatic", () => {
    const choices = withPlanChoice({}, "list-1", { kind: "store", storeId: "lidl" });
    const both = withPlanChoice(choices, "browser", { kind: "split" });
    expect(parsePlanChoices(JSON.stringify(both))).toEqual({ "list-1": { kind: "store", storeId: "lidl" }, browser: { kind: "split" } });
    expect(withPlanChoice(both, "list-1", { kind: "auto" })).toEqual({ browser: { kind: "split" } });
  });

  it("ignores broken or unknown entries", () => {
    expect(parsePlanChoices("{kaputt")).toEqual({});
    expect(parsePlanChoices(JSON.stringify({ a: { kind: "store", storeId: "unbekannt" }, b: null }))).toEqual({});
  });
});
