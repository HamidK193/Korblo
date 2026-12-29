import { describe, expect, it } from "vitest";
import { buildCartShareUrl, decodeCart, encodeCart, sanitizeCart } from "./cartShare";
import { browserBasicId } from "./listIds";

describe("geteilte Warenkörbe", () => {
  it("kodiert und dekodiert Produktmengen verlustfrei", () => {
    const cart = { milk_15: 2, "pasta__variant-1": 3 };
    expect(decodeCart(encodeCart(cart))).toEqual(cart);
  });

  it("behält Browser-Basics lokal und überträgt sie nicht per Kopierlink", () => {
    const localId = browserBasicId("toilet_paper_10");
    expect(sanitizeCart({ [localId]: 2 })).toEqual({ [localId]: 2 });
    expect(encodeCart({ [localId]: 2, toilet_paper_10: 1 })).toBe("toilet_paper_10:1");
    expect(decodeCart(`${localId}:2,toilet_paper_10:1`)).toEqual({ toilet_paper_10: 1 });
  });

  it("verwirft ungültige, übergroße und unbekannte Einträge", () => {
    const allowed = new Set(["milk_15"]);
    expect(sanitizeCart({ milk_15: 2, unknown: 1, negative: -1, huge: 100, decimal: 1.5 }, allowed)).toEqual({ milk_15: 2 });
    expect(decodeCart("__proto__:2,constructor:1,milk_15:3", allowed)).toEqual({ milk_15: 3 });
  });

  it("erhält andere URL-Parameter und ersetzt einen alten Korb", () => {
    const url = new URL(buildCartShareUrl(
      { milk_15: 2 },
      "https://preisfuchs.example/?demo=app-rabatte&cart=old:1",
      { includeAppDiscounts: true, includePersonalizedDiscounts: false }
    ));
    expect(url.searchParams.get("demo")).toBe("app-rabatte");
    expect(url.searchParams.get("app")).toBe("1");
    expect(url.searchParams.has("personalized")).toBe(false);
    expect(decodeCart(url.searchParams.get("cart"))).toEqual({ milk_15: 2 });
  });

  it("baut einen lesbaren Link ohne doppelte Kodierung (?cart=id:menge,…)", () => {
    const cart = { "article:0b1c-42": 1, milk_15: 2, "group:milch 1,5 %": 3 };
    const link = buildCartShareUrl(cart, "https://korblo.de/app/?app=1", { includeAppDiscounts: true, includePersonalizedDiscounts: false });
    expect(link).toBe("https://korblo.de/app/?cart=article:0b1c-42:1,milk_15:2,group:milch%25201%252C5%2520%2525:3&app=1");
    expect(link).not.toContain("%253A");
    expect(decodeCart(new URL(link).searchParams.get("cart"))).toEqual(cart);
    expect(buildCartShareUrl({}, link)).toBe("https://korblo.de/app/");
  });

  it("liest auch ältere Links aus Web (doppelt kodiert) und Android", () => {
    const web = new URL("https://korblo.de/app/?cart=article%253A0b1c-42%3A1%2Cmilk_15%3A2");
    const android = new URL("https://korblo.de/app/?cart=article%253A0b1c-42:1,milk_15:2");
    const expected = { "article:0b1c-42": 1, milk_15: 2 };
    expect(decodeCart(web.searchParams.get("cart"))).toEqual(expected);
    expect(decodeCart(android.searchParams.get("cart"))).toEqual(expected);
  });
});
