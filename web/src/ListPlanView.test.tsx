import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import { buildCartLines } from "./comparison";
import { formatEuro } from "./format";
import { planForList, type PlanOptions } from "./listPlan";
import { MarketComparison, PlanLines, SplitTip, storeStep } from "./ListPlanView";

// Drei Märkte nur mit Plus (docs/LISTE_PLAN.md, Regel 6a): Tipp, Vergleich, Hinweis ohne Plus und Einkaufsansicht.
function item(id: string, prices: [string, number][]): GroceryProduct {
  return {
    id,
    name: id.toUpperCase(),
    category: "Kochen & Backen",
    packageSize: "1 kg",
    symbolName: "cart",
    prices: prices.map(([retailer, price]): PriceObservation => ({
      id: `${id}-${retailer}`, retailer, storeLocation: "", price, observedAt: "2026-12-05", source: "Test", sourceDetail: "Test", confidence: 1
    }))
  };
}

const products = [
  item("a", [["Lidl", 0.79], ["Rewe", 1.59], ["Edeka", 1.49]]),
  item("b", [["Lidl", 2.79], ["Rewe", 0.89], ["Edeka", 2.49]]),
  item("c", [["Lidl", 3.49], ["Rewe", 3.59], ["Edeka", 1.79]]),
  item("d", [["Lidl", 1.09], ["Rewe", 1.99], ["Edeka", 1.79]])
];
const lines = buildCartLines({ a: 2, b: 1, c: 1, d: 1 }, products, null);
const planWith = (options: PlanOptions, choice: Parameters<typeof planForList>[2] = { kind: "auto" }) => planForList(lines, null, choice, options)!;
const noop = () => undefined;
// Text ohne Tags; Leerzeichen (auch das geschützte in „1,60 €“) vereinheitlicht.
const spaced = (value: string) => value.replace(/\s+/g, " ");
const text = (html: string) => spaced(html.replace(/<[^>]+>/g, " "));
const euro = (value: number) => spaced(formatEuro(value));

describe("Drei Märkte in der Liste", () => {
  it("names three markets in the tip with Plus, two without", () => {
    expect(text(renderToStaticMarkup(<SplitTip plan={planWith({ threeMarkets: true })} onChoose={noop} />)))
      .toContain(`Tipp: Lidl + Rewe + Edeka sparen ${euro(3.6)} mehr`);
    expect(text(renderToStaticMarkup(<SplitTip plan={planWith({})} onChoose={noop} />)))
      .toContain(`Tipp: Lidl + Edeka sparen ${euro(2)} mehr`);
  });

  it("offers three markets in the comparison only with Plus; without Plus one quiet line", () => {
    const plus = text(renderToStaticMarkup(<MarketComparison plan={planWith({ threeMarkets: true })} onChoose={noop} onClose={noop} onOpenPlus={noop} />));
    expect(plus).toContain("Auf drei Märkte aufteilen");
    expect(plus).toContain(`${euro(1.6)} günstiger als zwei Märkte, dafür drei Wege`);
    expect(plus).not.toContain("Mit Plus");

    const free = text(renderToStaticMarkup(<MarketComparison plan={planWith({})} onChoose={noop} onClose={noop} onOpenPlus={noop} />));
    expect(free).not.toContain("Auf drei Märkte aufteilen");
    expect(free).toContain(`Mit Plus: auf drei Märkte aufteilen, ${euro(1.6)} günstiger`);
  });

  it("groups the shopping view by store: first, then, last", () => {
    const html = text(renderToStaticMarkup(
      <PlanLines plan={planWith({ threeMarkets: true }, { kind: "split3" })} grouped onQuantity={noop} onRemove={noop} />
    ));
    expect(html).toMatch(/Zuerst Lidl .* Dann Rewe .* Zuletzt Edeka/);
    expect([0, 1].map((index) => storeStep(index, 2))).toEqual(["Zuerst", "Dann"]);
  });
});
