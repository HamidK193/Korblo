import { describe, expect, it } from "vitest";
import type { GroceryProduct, PriceObservation } from "./data";
import {
  buildCartLines,
  buildSingleStorePlans,
  filterProductsForComparison,
  getBestRetailerPrices,
  getFeaturedOffers,
  isObservationActive,
  isObservationStale
} from "./comparison";

const now = new Date("2026-08-28T12:00:00+02:00");

function price(overrides: Partial<PriceObservation> & Pick<PriceObservation, "id" | "retailer" | "price">): PriceObservation {
  return {
    storeLocation: "Baden-Württemberg",
    observedAt: "2026-08-28T08:00:00Z",
    source: "Testquelle",
    sourceDetail: "Test",
    confidence: 0.8,
    ...overrides
  };
}

function product(id: string, prices: PriceObservation[]): GroceryProduct {
  return {
    id,
    name: id,
    category: "Test",
    packageSize: "1 Stück",
    symbolName: "cart",
    prices
  };
}

describe("Preisbeobachtungen", () => {
  // Geändert am 08.12.2026: Ein Markt im Korbvergleich ist eine Kette (wie in der App),
  // nicht mehr jeder einzelne Beobachtungsort.
  it("combines observations from different branches of one chain into one single-store plan", () => {
    const items = [
      product("a", [price({ id: "a", retailer: "Lidl", locationSourceRef: "op:node/1", storeLocation: "Stuttgart", price: 1 })]),
      product("b", [price({ id: "b", retailer: "Lidl", locationSourceRef: "op:node/2", storeLocation: "Ulm", price: 2 })])
    ];
    const lines = buildCartLines({ a: 1, b: 1 }, items, null);
    const plans = buildSingleStorePlans(lines, null);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ retailer: "Lidl", chainId: "lidl", complete: true, total: 3 });
  });

  const nearbyLidl = { id: "node-1", retailer: "Lidl", name: "Lidl", address: "Hauptstraße 1", openingHours: "", lat: 48, lon: 9, distanceKm: 0.8 };
  const fartherLidl = { ...nearbyLidl, id: "node-2", distanceKm: 3.2 };
  const nearbyRewe = { ...nearbyLidl, id: "way-7", retailer: "Rewe", name: "Rewe", distanceKm: 1.4 };

  it("binds a price observed in a branch inside the radius to that branch", () => {
    const item = product("a", [price({ id: "a", retailer: "Lidl", locationSourceRef: "Open Prices:node/2", price: 1 })]);
    expect(getBestRetailerPrices(item, [nearbyLidl, fartherLidl], now)[0]).toMatchObject({ store: fartherLidl, observedAtStore: true });
  });

  it("counts a far-away observation only as a chain price when the chain has a store in the radius", () => {
    const item = product("a", [price({ id: "a", retailer: "Lidl", locationSourceRef: "Open Prices:way/999", storeLocation: "Ulm", price: 1 })]);
    expect(getBestRetailerPrices(item, [fartherLidl, nearbyLidl], now)[0]).toMatchObject({ store: nearbyLidl, observedAtStore: false });
    expect(getBestRetailerPrices(item, [nearbyRewe], now)).toEqual([]);
  });

  it("ignores every price once a location without stores in the radius is chosen", () => {
    const item = product("a", [price({ id: "a", retailer: "Lidl", price: 1 })]);
    expect(getBestRetailerPrices(item, [], now)).toEqual([]);
    expect(getBestRetailerPrices(item, null, now)).toHaveLength(1);
  });

  it("compares only standard supermarket chains and shows the chain name", () => {
    const item = product("a", [
      price({ id: "kaas", retailer: "Kaas - Frischdienst", locationSourceRef: "Open Prices:node/5", price: 0.5 }),
      price({ id: "dm", retailer: "dm-drogerie markt", price: 0.6 }),
      price({ id: "dansk", retailer: "Netto (Stavenhagen)", price: 0.7 }),
      price({ id: "netto", retailer: "Netto Marken-Discount", price: 0.9 })
    ]);
    // Netto (Stavenhagen) gehört seit 09.12.2026 zu Netto: der günstigere der beiden Netto-Preise zählt.
    const prices = getBestRetailerPrices(item, null, now);
    expect(prices.map((entry) => [entry.id, entry.chainId])).toEqual([["dansk", "netto"]]);
    const plans = buildSingleStorePlans(buildCartLines({ a: 1 }, [item], null), null);
    expect(plans.map((plan) => plan.retailer)).toEqual(["Netto"]);
  });

  it("Netto: a price counts in the radius only with a branch of its own company; plain „Netto“ with any", () => {
    const md = { ...nearbyLidl, id: "node-20", retailer: "Netto Marken-Discount", name: "Netto", distanceKm: 1 };
    const dansk = { ...nearbyLidl, id: "node-21", retailer: "Netto (Stavenhagen)", name: "Netto", distanceKm: 2 };
    const item = product("a", [
      price({ id: "dansk", retailer: "Netto (Stavenhagen)", price: 0.7, observedAt: "2026-08-20T08:00:00Z" }),
      price({ id: "md", retailer: "Netto Marken-Discount", price: 0.9, observedAt: "2026-08-27T08:00:00Z" })
    ]);
    // Ohne Standort: der günstigste Netto-Preis, auch wenn der andere Händler neuer beobachtet hat.
    expect(getBestRetailerPrices(item, null, now).map((entry) => entry.id)).toEqual(["dansk"]);
    expect(getBestRetailerPrices(item, [md], now)).toMatchObject([{ id: "md", chainId: "netto", store: md }]);
    expect(getBestRetailerPrices(item, [dansk], now)).toMatchObject([{ id: "dansk", chainId: "netto", store: dansk }]);
    expect(getBestRetailerPrices(item, [md, dansk], now)).toMatchObject([{ id: "dansk", store: dansk }]);
    // Beobachtet in einer Filiale des anderen Händlers: zählt nicht als dort beobachtet.
    const observedAtMd = product("b", [price({ id: "dk", retailer: "Netto (Stavenhagen)", locationSourceRef: "Open Prices:node/20", price: 1 })]);
    expect(getBestRetailerPrices(observedAtMd, [md], now)).toEqual([]);

    const plain = product("c", [price({ id: "plain", retailer: "Netto", price: 1 })]);
    expect(getBestRetailerPrices(plain, [dansk], now)).toMatchObject([{ id: "plain", chainId: "netto", store: dansk }]);
    expect(getBestRetailerPrices(plain, [nearbyLidl], now)).toEqual([]);

    // Liste: der Plan-Preis ist die Beobachtung selbst (Preis, Artikel und Datum gehören zusammen).
    const plans = buildSingleStorePlans(buildCartLines({ a: 1 }, [item], [md]), [md]);
    expect(plans).toHaveLength(1);
    expect(plans[0].rows[0].price).toMatchObject({ id: "md", price: 0.9, observedAt: "2026-08-27T08:00:00Z" });
  });

  it("keeps Aldi Nord and Aldi Süd apart", () => {
    const item = product("a", [
      price({ id: "nord", retailer: "Aldi Nord", price: 1 }),
      price({ id: "sued", retailer: "ALDI SÜD", price: 1.1 })
    ]);
    expect(getBestRetailerPrices(item, null, now).map((entry) => entry.chainId).sort()).toEqual(["aldi", "aldi_nord"]);
  });

  it("prefers the observation from the nearby branch over a newer one from elsewhere", () => {
    const item = product("a", [
      price({ id: "here", retailer: "Lidl", locationSourceRef: "Open Prices:node/1", price: 1.2, observedAt: "2026-08-20T08:00:00Z" }),
      price({ id: "elsewhere", retailer: "Lidl", locationSourceRef: "Open Prices:node/9", price: 1.0, observedAt: "2026-08-27T08:00:00Z" })
    ]);
    expect(getBestRetailerPrices(item, [nearbyLidl], now)).toMatchObject([{ id: "here" }]);
  });

  it("excludes invalid and future observation dates", () => {
    expect(isObservationActive(price({ id: "bad", retailer: "Lidl", price: 1, observedAt: "invalid" }), now)).toBe(false);
    expect(isObservationActive(price({ id: "future", retailer: "Lidl", price: 1, observedAt: "2099-01-01" }), now)).toBe(false);
  });

  it("verwendet je Händler die neueste Beobachtung statt des historischen Tiefstpreises", () => {
    const item = product("milch", [
      price({ id: "old", retailer: "Lidl", price: 0.79, observedAt: "2026-08-01T08:00:00Z" }),
      price({ id: "new", retailer: "Lidl", price: 1.09, observedAt: "2026-08-28T08:00:00Z" })
    ]);

    expect(getBestRetailerPrices(item, null, now)).toMatchObject([{ id: "new", price: 1.09 }]);
  });

  it("vergleicht die neueste reguläre Beobachtung mit einem weiterhin gültigen App-Preis", () => {
    const item = product("milch", [
      price({ id: "regular-old", retailer: "Lidl", price: 0.79, observedAt: "2026-08-01T08:00:00Z" }),
      price({ id: "app-active", retailer: "Lidl", price: 0.89, observedAt: "2026-08-25T08:00:00Z", requiresApp: true, validUntil: "2026-08-30" }),
      price({ id: "regular-new", retailer: "Lidl", price: 1.09, observedAt: "2026-08-28T08:00:00Z" })
    ]);

    expect(getBestRetailerPrices(item, null, now)).toMatchObject([{ id: "app-active", price: 0.89 }]);
  });

  it("bevorzugt bei gleichem Preis die Variante ohne App-Bedingung", () => {
    const item = product("butter", [
      price({ id: "regular", retailer: "Edeka", price: 1.99 }),
      price({ id: "app", retailer: "Edeka", price: 1.99, requiresApp: true })
    ]);

    expect(getBestRetailerPrices(item, null, now)).toMatchObject([{ id: "regular" }]);
  });

  it("schließt abgelaufene und noch nicht gültige Angebote aus", () => {
    expect(isObservationActive(price({ id: "expired", retailer: "Rewe", price: 1, validUntil: "2026-08-27" }), now)).toBe(false);
    expect(isObservationActive(price({ id: "future", retailer: "Rewe", price: 1, validFrom: "2026-08-29" }), now)).toBe(false);
  });

  it("markiert mehr als 30 Tage alte Beobachtungen als möglicherweise veraltet", () => {
    expect(isObservationStale(price({ id: "old", retailer: "Lidl", price: 1, observedAt: "2026-07-20T08:00:00Z" }), now)).toBe(true);
    expect(isObservationStale(price({ id: "recent", retailer: "Lidl", price: 1, observedAt: "2026-08-20T08:00:00Z" }), now)).toBe(false);
  });

  it("nimmt App- und personalisierte Preise nur nach getrenntem Opt-in auf", () => {
    const item = product("kaffee", [
      price({ id: "regular", retailer: "Edeka", price: 5.99 }),
      price({ id: "app", retailer: "Edeka", price: 4.99, requiresApp: true }),
      price({ id: "personal", retailer: "Edeka", price: 3.99, requiresApp: true, personalized: true })
    ]);

    const regularOnly = filterProductsForComparison([item], {
      includeAppDiscounts: false,
      includePersonalizedDiscounts: false
    }, now)[0];
    const publicApp = filterProductsForComparison([item], {
      includeAppDiscounts: true,
      includePersonalizedDiscounts: false
    }, now)[0];
    const all = filterProductsForComparison([item], {
      includeAppDiscounts: true,
      includePersonalizedDiscounts: true
    }, now)[0];

    expect(regularOnly.prices.map((entry) => entry.id)).toEqual(["regular"]);
    expect(publicApp.prices.map((entry) => entry.id)).toEqual(["regular", "app"]);
    expect(all.prices.map((entry) => entry.id)).toEqual(["regular", "app", "personal"]);
  });
});

describe("Warenkorbvergleich", () => {
  it("weist fehlende Preise aus und behandelt die Summe als Teilsumme", () => {
    const priced = product("brot", [price({ id: "bread", retailer: "Aldi Süd", price: 1.5 })]);
    const missing = product("salz", []);
    const lines = buildCartLines({ brot: 2, salz: 1 }, [priced, missing], null);
    const [plan] = buildSingleStorePlans(lines, null);

    expect(plan.total).toBe(3);
    expect(plan.availableCount).toBe(1);
    expect(plan.missingCount).toBe(1);
    expect(plan.complete).toBe(false);
    expect(plan.rows.find((row) => row.product.id === "salz")?.lineTotal).toBeUndefined();
  });

  it("sortiert vollständige Ein-Laden-Pläne vor billigeren Teilplänen", () => {
    const first = product("a", [
      price({ id: "a-lidl", retailer: "Lidl", price: 1 }),
      price({ id: "a-rewe", retailer: "Rewe", price: 2 })
    ]);
    const second = product("b", [price({ id: "b-rewe", retailer: "Rewe", price: 2 })]);
    const lines = buildCartLines({ a: 1, b: 1 }, [first, second], null);

    const plans = buildSingleStorePlans(lines, null);
    expect(plans[0]).toMatchObject({ retailer: "Rewe", total: 4, complete: true, missingCount: 0 });
    expect(plans[1]).toMatchObject({ retailer: "Lidl", total: 1, complete: false, missingCount: 1 });
  });
});

describe("Gerade beobachtet", () => {
  it("shows the newest observations first, offers first on the same day", () => {
    const products = [
      product("old-offer", [price({ id: "o1", retailer: "Lidl", price: 0.49, offerType: "sale", observedAt: "2026-08-03T08:00:00Z" })]),
      product("new-regular", [price({ id: "o2", retailer: "Rewe", price: 2.49, observedAt: "2026-08-27T09:00:00Z" })]),
      product("new-offer", [price({ id: "o3", retailer: "Aldi Süd", price: 1.99, offerType: "sale", observedAt: "2026-08-27T07:00:00Z" })]),
      product("middle", [price({ id: "o4", retailer: "Penny", price: 0.99, observedAt: "2026-08-20T08:00:00Z" })])
    ];
    expect(getFeaturedOffers(products, null).map((item) => item.product.id)).toEqual(["new-offer", "new-regular", "middle", "old-offer"]);
  });
});
