import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cheapestOfferPerRetailer,
  formatReferenceAmount,
  loadBasicOffers,
  loadBasicSummaries,
  type BasicOffer
} from "./basics";

const client = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: client }));

function viewLookup() {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    abortSignal: vi.fn()
  };
  client.from.mockReturnValue(query);
  return query;
}

function offer(overrides: Partial<BasicOffer> & Pick<BasicOffer, "id" | "retailerName" | "comparablePrice">): BasicOffer {
  return {
    basicType: "butter_250",
    productName: "Deutsche Markenbutter",
    brandName: null,
    price: overrides.comparablePrice,
    referenceAmount: 250,
    referenceUnit: "g",
    packageLabel: "250 g",
    observedAt: "2026-12-06T08:00:00Z",
    validUntil: null,
    regularPrice: null,
    requiresApp: false,
    appName: null,
    ...overrides
  };
}

const priceRow = {
  basic_type: "butter_250",
  basic_name: "Butter · 250 g",
  reference_amount: "250",
  reference_unit: "g",
  comparable_price: "1.99",
  observation_id: "obs-1",
  product_name: "Deutsche Markenbutter",
  brand_name: "Milbona",
  retailer_name: "Lidl",
  price: "1.99",
  package: { original: "250 g", total: "250", unit: "g" },
  observed_at: "2026-12-06T08:00:00Z",
  valid_until: "2026-12-12",
  offer_type: "sale",
  regular_price: "2.39",
  requires_app: false,
  app_name: null,
  source: "Testquelle",
  source_url: "https://example.org"
};

beforeEach(() => {
  client.from.mockReset();
});

describe("basics", () => {
  it("loads the summary in position order and converts numeric text", async () => {
    const view = viewLookup();
    view.abortSignal.mockResolvedValue({
      data: [
        {
          basic_type: "milk_35",
          basic_name: "Milch 3,5 % · 1 l",
          position: 0,
          reference_amount: "1000",
          reference_unit: "ml",
          offer_count: 12,
          retailer_count: "4",
          min_comparable_price: "0.99",
          newest_observed_at: "2026-12-06T08:00:00Z"
        },
        {
          basic_type: "broken",
          basic_name: "Ohne Preis",
          position: 1,
          reference_amount: 500,
          reference_unit: "g",
          offer_count: 0,
          retailer_count: 0,
          min_comparable_price: null,
          newest_observed_at: null
        }
      ],
      error: null
    });
    const { signal } = new AbortController();

    await expect(loadBasicSummaries(signal)).resolves.toEqual([{
      id: "milk_35",
      name: "Milch 3,5 % · 1 l",
      referenceAmount: 1000,
      referenceUnit: "ml",
      offerCount: 12,
      retailerCount: 4,
      minComparablePrice: 0.99,
      newestObservedAt: "2026-12-06T08:00:00Z"
    }]);
    expect(client.from).toHaveBeenCalledWith("public_basic_summary");
    expect(view.select).toHaveBeenCalledWith("*");
    expect(view.order).toHaveBeenCalledWith("position");
    expect(view.abortSignal).toHaveBeenCalledWith(signal);
  });

  it("returns an empty list while the views are missing or the request fails", async () => {
    const view = viewLookup();
    view.abortSignal
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST205", message: "Could not find the table 'public.public_basic_summary'" } })
      .mockRejectedValueOnce(new Error("Verbindung unterbrochen"))
      .mockResolvedValueOnce({ data: null, error: { message: "permission denied" } })
      .mockRejectedValueOnce(new Error("Verbindung unterbrochen"));
    const { signal } = new AbortController();

    await expect(loadBasicSummaries(signal)).resolves.toEqual([]);
    await expect(loadBasicSummaries(signal)).resolves.toEqual([]);
    await expect(loadBasicOffers("butter_250", signal)).resolves.toEqual([]);
    await expect(loadBasicOffers("butter_250", signal)).resolves.toEqual([]);
    await expect(loadBasicOffers("", signal)).resolves.toEqual([]);
    expect(client.from).toHaveBeenCalledTimes(4);
  });

  it("loads the offers of one type by comparable price without the source", async () => {
    const view = viewLookup();
    view.abortSignal.mockResolvedValue({
      data: [
        priceRow,
        { ...priceRow, observation_id: "obs-2", retailer_name: "Rewe", regular_price: "1.50", offer_type: "app_discount", requires_app: undefined, app_name: "REWE-App" },
        { ...priceRow, observation_id: "obs-3", comparable_price: null }
      ],
      error: null
    });
    const { signal } = new AbortController();

    const offers = await loadBasicOffers("butter_250", signal);

    expect(client.from).toHaveBeenCalledWith("public_basic_prices");
    expect(view.eq).toHaveBeenCalledWith("basic_type", "butter_250");
    expect(view.order).toHaveBeenCalledWith("comparable_price");
    expect(offers).toEqual([
      {
        id: "obs-1",
        basicType: "butter_250",
        productName: "Deutsche Markenbutter",
        brandName: "Milbona",
        retailerName: "Lidl",
        price: 1.99,
        comparablePrice: 1.99,
        referenceAmount: 250,
        referenceUnit: "g",
        packageLabel: "250 g",
        observedAt: "2026-12-06T08:00:00Z",
        validUntil: "2026-12-12",
        regularPrice: 2.39,
        requiresApp: false,
        appName: null
      },
      expect.objectContaining({ id: "obs-2", retailerName: "Rewe", regularPrice: null, requiresApp: true, appName: "REWE-App" })
    ]);
    expect(offers[0]).not.toHaveProperty("source");
  });

  it("keeps the cheapest offer per chain and sorts by comparable price", () => {
    const offers = [
      offer({ id: "lidl-old", retailerName: "Lidl", comparablePrice: 1.79, observedAt: "2026-11-30T08:00:00Z" }),
      offer({ id: "rewe", retailerName: "Rewe", comparablePrice: 1.69 }),
      offer({ id: "lidl-new", retailerName: " LIDL ", comparablePrice: 1.79, observedAt: "2026-12-05T08:00:00Z" }),
      offer({ id: "lidl-dear", retailerName: "Lidl", comparablePrice: 2.29 }),
      offer({ id: "edeka", retailerName: "Edeka", comparablePrice: 2.49 })
    ];

    expect(cheapestOfferPerRetailer(offers).map(item => item.id)).toEqual(["rewe", "lidl-new", "edeka"]);
  });

  it("leaves out app-only prices unless they are wanted", () => {
    const offers = [
      offer({ id: "lidl-app", retailerName: "Lidl", comparablePrice: 1.49, requiresApp: true, appName: "Lidl Plus" }),
      offer({ id: "lidl", retailerName: "Lidl", comparablePrice: 1.89 }),
      offer({ id: "rewe-app", retailerName: "Rewe", comparablePrice: 1.59, requiresApp: true }),
      offer({ id: "aldi", retailerName: "Aldi Süd", comparablePrice: 1.79 })
    ];

    expect(cheapestOfferPerRetailer(offers).map(item => item.id)).toEqual(["lidl-app", "rewe-app", "aldi"]);
    expect(cheapestOfferPerRetailer(offers, { includeAppOffers: false }).map(item => item.id)).toEqual(["aldi", "lidl"]);
  });

  it("names the reference amount in shopping units", () => {
    expect(formatReferenceAmount(1000, "g")).toBe("1\u00a0kg");
    expect(formatReferenceAmount(1000, "ml")).toBe("1\u00a0l");
    expect(formatReferenceAmount(10000, "ml")).toBe("10\u00a0l");
    expect(formatReferenceAmount(1500, "g")).toBe("1,5\u00a0kg");
    expect(formatReferenceAmount(500, "g")).toBe("500\u00a0g");
    expect(formatReferenceAmount(10, "Stück")).toBe("10\u00a0Stück");
  });
});

describe("Basics je Kette (chain_name)", () => {
  it("nimmt chain_name als Kette und zeigt jede Kette einmal, Netto nicht doppelt", async () => {
    const rows = [
      { ...priceRow, observation_id: "n1", retailer_name: "Netto Marken-Discount", chain_name: "Netto", price: "2.19", comparable_price: "2.19", observed_at: "2026-12-10T08:00:00Z" },
      { ...priceRow, observation_id: "n2", retailer_name: "Netto Dansk", chain_name: "Netto", price: "1.89", comparable_price: "1.89", observed_at: "2026-12-12T08:00:00Z" },
      { ...priceRow, observation_id: "l1", retailer_name: "Lidl", chain_name: "Lidl", price: "1.99", comparable_price: "1.99" },
      { ...priceRow, observation_id: "a1", retailer_name: "ALDI SÜD Filiale 12", chain_name: "Aldi Süd", price: "2.09", comparable_price: "2.09" },
      { ...priceRow, observation_id: "x1", retailer_name: "Penny", chain_name: null, price: "2.29", comparable_price: "2.29" }
    ];
    viewLookup().abortSignal.mockResolvedValue({ data: rows, error: null });
    const offers = await loadBasicOffers("butter_250", new AbortController().signal);
    const best = cheapestOfferPerRetailer(offers);
    expect(best.map((item) => [item.retailerName, item.price])).toEqual([
      ["Netto", 1.89], ["Lidl", 1.99], ["Aldi Süd", 2.09], ["Penny", 2.29]
    ]);
    expect(best[0].observedAt).toBe("2026-12-12T08:00:00Z");
    expect(new Set(best.map((item) => item.retailerName)).size).toBe(4);
  });
});
