import { describe, expect, it } from "vitest";
import type { BasicOffer, BasicSummary } from "./basics";
import { basicCards } from "./BasicsSection";

const quark: BasicSummary = {
  id: "quark_500", name: "Speisequark · 500 g", referenceAmount: 500, referenceUnit: "g",
  offerCount: 2, retailerCount: 2, minComparablePrice: 0.69, newestObservedAt: "2026-12-09"
};

const offer = (overrides: Partial<BasicOffer>): BasicOffer => ({
  id: "o1", basicType: "quark_500", productName: "Magerquark", brandName: "Milbona", retailerName: "Lidl",
  price: 0.79, comparablePrice: 0.79, referenceAmount: 500, referenceUnit: "g", packageLabel: "500 g",
  observedAt: "2026-12-01", validUntil: null, regularPrice: null, requiresApp: false, appName: null,
  ...overrides
});

describe("basicCards", () => {
  it("shows no card before the offers are loaded (summary price and date may come from different offers)", () => {
    expect(basicCards([quark], {}, false)).toEqual([]);
  });

  it("takes price and date from the same, cheapest offer", () => {
    const cards = basicCards([quark], {
      quark_500: [
        offer({ id: "cheap", price: 0.69, comparablePrice: 0.69, retailerName: "Aldi Süd", observedAt: "2026-12-02" }),
        offer({ id: "new", price: 0.89, comparablePrice: 0.89, retailerName: "Rewe", observedAt: "2026-12-09" })
      ]
    }, false);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ price: 0.69, markets: 2 });
    expect(cards[0].observedAt).toContain("2026-12-02");
  });

  it("drops a basic without an offer of a standard chain", () => {
    expect(basicCards([quark], { quark_500: [offer({ retailerName: "Hofladen Beispiel" })] }, false)).toEqual([]);
  });
});
