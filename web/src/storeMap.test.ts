import { describe, expect, it } from "vitest";
import { formatDistance, mapStores, mapSummary, nearestStores } from "./storeMap";
import type { StoreInfo } from "./stores";

function store(id: string, retailer: string, distanceKm: number): StoreInfo {
  return { id, retailer, name: retailer, address: "Hauptstraße 1, 10115 Berlin", openingHours: "", lat: 52.5, lon: 13.4, distanceKm };
}

describe("mapStores", () => {
  it("zeigt nur Standardketten im gewählten Umkreis", () => {
    const stores = [store("a", "Lidl", 0.4), store("b", "dm-drogerie markt", 0.8), store("c", "REWE", 3.2), store("d", "Aldi Süd", 7.5)];
    expect(mapStores(stores, 5).map((entry) => [entry.id, entry.chainId])).toEqual([["a", "lidl"], ["c", "rewe"]]);
    expect(mapStores(stores, 10).map((entry) => entry.id)).toEqual(["a", "c", "d"]);
  });

  it("zeigt alle Filialen, auch sehr viele (die Karte gruppiert sie)", () => {
    const many = Array.from({ length: 150 }, (_, index) => store(String(index), "Penny", 1));
    expect(mapStores(many, 5)).toHaveLength(150);
  });
});

describe("mapSummary", () => {
  it("zählt Filialen und Märkte", () => {
    const stores = mapStores([store("a", "Lidl", 1), store("b", "Lidl", 2), store("c", "Penny", 3)], 5);
    expect(mapSummary(stores, 5)).toBe("3 Filialen von 2 Märkten im Umkreis von 5 km");
    expect(mapSummary(stores.slice(0, 1), 2)).toBe("1 Filiale von 1 Markt im Umkreis von 2 km");
    expect(mapSummary([], 2)).toBe("Keine Filiale der großen Ketten im Umkreis von 2 km");
  });
});

describe("formatDistance", () => {
  it("schreibt Meter unter 1 km, sonst Kilometer mit Komma", () => {
    expect(formatDistance(0.437)).toBe("440 m");
    expect(formatDistance(0.001)).toBe("10 m");
    expect(formatDistance(1.24)).toBe("1,2 km");
    expect(formatDistance(10)).toBe("10 km");
  });
});

describe("nearestStores", () => {
  it("die zehn nächsten, Rest als Zahl", () => {
    const stores = Array.from({ length: 13 }, (_, index) => ({ id: `s${index}`, distanceKm: 13 - index, chainId: "lidl", chain: "Lidl" })) as unknown as Parameters<typeof nearestStores>[0];
    const result = nearestStores(stores);
    expect(result.shown).toHaveLength(10);
    expect(result.shown[0].distanceKm).toBe(1);
    expect(result.more).toBe(3);
    expect(nearestStores(stores.slice(0, 4)).more).toBe(0);
  });
});
