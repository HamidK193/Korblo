import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GroceryProduct, PriceObservation } from "./data";
import { NBSP, formatEuro } from "./format";
import { translator } from "./locales/messages";
import {
  ALERT_DUPLICATE_TEXT,
  ALERT_NO_PRICE_TEXT,
  ALERT_PLUS_TEXT,
  ALERT_SIGN_IN_TEXT,
  alertItemFor,
  alertPriceText,
  alertTargetText,
  parsePriceAlerts,
  parseWishPrice,
  priceAlertErrorText,
  supabasePriceAlertService,
  todayBestPrice,
  unreadAlertCount,
  wishPriceInput
} from "./priceAlerts";

const ARTICLE = "3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f";

function price(value: number, extra: Partial<PriceObservation> = {}): PriceObservation {
  return { id: `p${value}`, retailer: "Lidl", storeLocation: "", price: value, observedAt: "2026-12-03", source: "", sourceDetail: "", confidence: 1, ...extra };
}

function product(extra: Partial<GroceryProduct>): GroceryProduct {
  return { id: "x", name: "Butter", category: "Molkerei", packageSize: "250 g", symbolName: "", prices: [], ...extra };
}

describe("price alert rows", () => {
  it("reads my_price_alerts rows (numeric as number or text)", () => {
    const [alert] = parsePriceAlerts([
      {
        id: "a1", item_id: "butter_250", item_name: "Butter 250 g", max_price: null, baseline_price: "1.79",
        created_at: "2026-12-09T10:00:00Z", best_price: 1.59, best_retailer: "Lidl", best_observed_at: "2026-12-08T08:00:00Z",
        match_price: 1.59, match_retailer: "Lidl", match_observed_at: "2026-12-08T08:00:00Z", matched_at: "2026-12-09T10:00:00Z",
        unread: true, paused: false
      },
      { id: 5 },
      null
    ]);
    expect(alert).toMatchObject({ id: "a1", itemId: "butter_250", maxPrice: null, baselinePrice: 1.79, bestPrice: 1.59, matchPrice: 1.59, unread: true, paused: false });
    expect(parsePriceAlerts(null)).toEqual([]);
    expect(unreadAlertCount([alert, { ...alert, id: "a2", unread: false }])).toBe(1);
  });

  it("describes target and prices, Basics per reference amount", () => {
    expect(alertTargetText({ maxPrice: 1.49, baselinePrice: 1.79 })).toBe(`Wunschpreis ${formatEuro(1.49)}`);
    expect(alertTargetText({ maxPrice: null, baselinePrice: 1.79 }, "250 g")).toBe(`günstiger als ${formatEuro(1.79)} je 250 g`);
    expect(alertTargetText({ maxPrice: null, baselinePrice: null })).toBe("");
    expect(alertPriceText(1.59, "250 g").replace(/\s/g, " ")).toBe("1,59 € je 250 g");
  });

  it("keeps EUR and uses translated units in target prices", () => {
    expect(alertTargetText({ maxPrice: 1.49, baselinePrice: null }, "250 g", translator("en"))).toBe(`Target price ${formatEuro(1.49)} per 250 g`);
    expect(alertPriceText(1.59, "6 Stück", translator("tr"))).toBe(`6 adet için ${formatEuro(1.59)}`);
  });
});

describe("wish price input", () => {
  it("accepts German and dotted decimals", () => {
    expect(parseWishPrice("1,49")).toEqual({ ok: true, value: 1.49 });
    expect(parseWishPrice(" 1.5 € ")).toEqual({ ok: true, value: 1.5 });
    expect(parseWishPrice("2")).toEqual({ ok: true, value: 2 });
    expect(parseWishPrice("1.234,50")).toEqual({ ok: true, value: 1234.5 });
    expect(parseWishPrice("")).toEqual({ ok: true, value: null });
  });

  it("rejects nonsense, zero and huge amounts", () => {
    expect(parseWishPrice("abc").ok).toBe(false);
    expect(parseWishPrice("1,499").ok).toBe(false);
    expect(parseWishPrice("0").ok).toBe(false);
    expect(parseWishPrice("10000").ok).toBe(false);
  });

  it("formats a stored wish price for the field", () => {
    expect(wishPriceInput(1.5)).toBe("1,50");
    expect(wishPriceInput(null)).toBe("");
  });
});

describe("price alert errors", () => {
  it("maps server errors to the texts from docs/PREISALARME.md", () => {
    expect(priceAlertErrorText({ code: "P0001", message: "plus_required" })).toBe(ALERT_PLUS_TEXT);
    expect(priceAlertErrorText({ code: "P0001", message: "no_price" })).toBe(ALERT_NO_PRICE_TEXT);
    expect(priceAlertErrorText({ code: "23505", message: 'duplicate key value violates unique constraint "price_alerts_user_id_item_id_key"' })).toBe(ALERT_DUPLICATE_TEXT);
    expect(priceAlertErrorText({ message: "not authenticated" })).toBe(ALERT_SIGN_IN_TEXT);
    expect(priceAlertErrorText(new TypeError("Failed to fetch"))).toBe("Keine Verbindung. Versuch es gleich noch einmal.");
    expect(priceAlertErrorText("boom")).toBe("Das hat nicht geklappt. Versuch es gleich noch einmal.");
  });
});

describe("alert item of a product", () => {
  it("uses the type id for Basics and the lowest public price", () => {
    const basic = product({ id: "butter_250", basicType: true, prices: [price(1.39, { requiresApp: true }), price(1.59), price(1.79)] });
    expect(alertItemFor(basic)).toEqual({ itemId: "butter_250", itemName: "Butter 250 g", reference: `250${NBSP}g`, todayPrice: 1.59 });
  });

  it("uses the article id for catalog articles, only with that article's prices", () => {
    const article = product({
      id: `article:${ARTICLE}`,
      articleId: ARTICLE,
      name: "Markenbutter",
      prices: [price(1.29, { articleId: "other" }), price(1.99, { articleId: ARTICLE }), price(1.69, { personalized: true })]
    });
    expect(alertItemFor(article)).toMatchObject({ itemId: ARTICLE, todayPrice: 1.99 });
    expect(alertItemFor(article)?.reference).toBeUndefined();
  });

  it("offers no alert for unchecked or unknown products", () => {
    expect(alertItemFor(product({ id: "review:abc", reviewRequired: true }))).toBeUndefined();
    expect(alertItemFor(product({ id: "milk_15__x1y2" }))).toBeUndefined();
    expect(todayBestPrice(product({}))).toBeUndefined();
  });
});

describe("price alert service", () => {
  it("writes only the allowed columns and loads through the RPC", async () => {
    const calls: Array<[string, unknown]> = [];
    const chain = (result = { data: null, error: null }) => ({
      eq: async (column: string, value: unknown) => {
        calls.push([`eq ${column}`, value]);
        return result;
      },
      in: async (column: string, values: unknown) => {
        calls.push([`in ${column}`, values]);
        return result;
      }
    });
    const from = vi.fn(() => ({
      insert: async (row: unknown) => {
        calls.push(["insert", row]);
        return { data: null, error: null };
      },
      update: (row: unknown) => {
        calls.push(["update", row]);
        return chain();
      },
      delete: () => {
        calls.push(["delete", null]);
        return chain();
      }
    }));
    const rpc = vi.fn(async () => ({ data: [], error: null }));
    const service = supabasePriceAlertService({ from, rpc } as unknown as SupabaseClient);

    await service.create({ itemId: "butter_250", itemName: "Butter 250 g" }, null);
    await service.setMaxPrice("a1", 1.49);
    await service.markSeen(["a1", "a2"]);
    await service.markSeen([]);
    await service.remove("a1");
    expect(await service.load()).toEqual([]);

    expect(from).toHaveBeenCalledWith("price_alerts");
    expect(rpc).toHaveBeenCalledWith("my_price_alerts");
    expect(calls[0]).toEqual(["insert", { item_id: "butter_250", item_name: "Butter 250 g", max_price: null }]);
    expect(calls.slice(1, 3)).toEqual([["update", { max_price: 1.49 }], ["eq id", "a1"]]);
    expect(Object.keys(calls[3][1] as object)).toEqual(["seen_at"]);
    expect(calls[4]).toEqual(["in id", ["a1", "a2"]]);
    expect(calls.slice(5)).toEqual([["delete", null], ["eq id", "a1"]]);
  });

  it("passes server errors on", async () => {
    const from = () => ({ insert: async () => ({ data: null, error: { message: "plus_required" } }) });
    const service = supabasePriceAlertService({ from } as unknown as SupabaseClient);
    const error = await service.create({ itemId: ARTICLE, itemName: "X" }, 2).catch((caught: unknown) => caught);
    expect(priceAlertErrorText(error)).toBe(ALERT_PLUS_TEXT);
  });
});
