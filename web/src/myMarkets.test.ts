import { describe, expect, it } from "vitest";
import { chains, type ChainId } from "./chains";
import type { GroceryProduct, PriceObservation } from "./data";
import {
  MY_MARKETS_STORAGE_KEY,
  allMarkets,
  inMyMarkets,
  isAllMarkets,
  isMarketSelected,
  loadMyMarkets,
  offersInMyMarkets,
  parseMyMarkets,
  saveMyMarkets,
  serializeMyMarkets,
  toggleMyMarket
} from "./myMarkets";

const allIds = chains.map((chain) => chain.id);
const without = (...ids: ChainId[]) => new Set(allIds.filter((id) => !ids.includes(id)));

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value)
  };
}

describe("Meine Märkte speichern", () => {
  it("nimmt ohne gespeicherten Wert alle Standardketten", () => {
    expect([...loadMyMarkets(memoryStorage())]).toEqual(allIds);
    expect(isAllMarkets(loadMyMarkets(memoryStorage()))).toBe(true);
    expect(isAllMarkets(loadMyMarkets(undefined))).toBe(true);
  });

  it("merkt sich die Auswahl über das Neuladen", () => {
    const storage = memoryStorage();
    saveMyMarkets(without("lidl", "netto"), storage);
    expect(JSON.parse(storage.values.get(MY_MARKETS_STORAGE_KEY)!)).toEqual({ off: ["lidl", "netto"] });
    const loaded = loadMyMarkets(storage);
    expect(loaded.has("lidl")).toBe(false);
    expect(loaded.has("netto")).toBe(false);
    expect(loaded.has("rewe")).toBe(true);
    expect(loaded.size).toBe(allIds.length - 2);
  });

  it("verträgt unlesbare, fremde und alte Werte", () => {
    expect(isAllMarkets(parseMyMarkets("{kaputt"))).toBe(true);
    expect(isAllMarkets(parseMyMarkets("[]"))).toBe(true);
    expect(isAllMarkets(parseMyMarkets(JSON.stringify({ off: ["globus", 3, null] })))).toBe(true);
    // Händler-Kennung von Netto (Stavenhagen) schaltet die ganze Kette Netto aus.
    expect(parseMyMarkets(JSON.stringify({ off: ["netto_dansk", "aldi_sued"] }))).toEqual(without("netto", "aldi"));
    // Alle aus gibt es nicht: dann gelten wieder alle.
    expect(isAllMarkets(parseMyMarkets(serializeMyMarkets(new Set())))).toBe(true);
  });

  it("funktioniert ohne Speicher", () => {
    const broken = {
      getItem: () => { throw new Error("gesperrt"); },
      setItem: () => { throw new Error("gesperrt"); }
    };
    expect(isAllMarkets(loadMyMarkets(broken))).toBe(true);
    expect(() => saveMyMarkets(without("lidl"), broken)).not.toThrow();
  });
});

describe("Meine Märkte wählen", () => {
  it("schaltet Märkte um, der letzte bleibt an", () => {
    expect(toggleMyMarket(allMarkets(), "lidl")).toEqual(without("lidl"));
    expect(toggleMyMarket(without("lidl"), "lidl")).toEqual(allMarkets());
    const one = new Set<ChainId>(["rewe"]);
    expect(toggleMyMarket(one, "rewe")).toEqual(one);
  });

  it("lässt nur Preise der gewählten Märkte zählen, Netto als eine Kette", () => {
    const price = (retailer: string) => ({ id: retailer, retailer, price: 1, observedAt: "2026-12-08" }) as PriceObservation;
    const product = { id: "p", prices: [price("Lidl"), price("Netto Marken-Discount"), price("Netto (Stavenhagen)"), price("Rewe"), price("dm-drogerie markt")] } as GroceryProduct;
    expect(inMyMarkets(product, allMarkets())).toBe(product);
    expect(inMyMarkets(product, without("netto")).prices.map((item) => item.retailer)).toEqual(["Lidl", "Rewe", "dm-drogerie markt"]);
    expect(inMyMarkets(product, without("lidl", "rewe")).prices.map((item) => item.retailer))
      .toEqual(["Netto Marken-Discount", "Netto (Stavenhagen)", "dm-drogerie markt"]);
    expect(isMarketSelected("ALDI SÜD", without("aldi"))).toBe(false);
    expect(isMarketSelected("Aldi Nord", without("aldi"))).toBe(true);
  });

  it("filtert Basics-Angebote je Typ", () => {
    const offers = { butter_250: [{ retailerName: "Lidl" }, { retailerName: "Rewe" }], milk_15: [{ retailerName: "Lidl" }] };
    expect(offersInMyMarkets(offers, allMarkets())).toBe(offers);
    expect(offersInMyMarkets(offers, without("lidl"))).toEqual({ butter_250: [{ retailerName: "Rewe" }], milk_15: [] });
  });
});
