import { describe, expect, it } from "vitest";
import type { PriceObservation } from "./data";
import {
  DEFAULT_RADIUS_KM,
  MAX_AGE_DAYS,
  RADIUS_OPTIONS,
  germanCalendarDay,
  hasBioWord,
  isBioProduct,
  isOfferPrice,
  isPrivateLabel,
  isWithinDays,
  nearestRadius,
  withRecentPrices
} from "./searchFilters";

describe("Umkreis", () => {
  it("bietet überall dieselben Stufen, Standard 5 km", () => {
    expect(RADIUS_OPTIONS).toEqual([2, 5, 10, 15, 25]);
    expect(DEFAULT_RADIUS_KM).toBe(5);
  });

  it("legt gespeicherte Werte außerhalb der Stufen auf die nächste Stufe", () => {
    expect(nearestRadius(30)).toBe(25);
    expect(nearestRadius(100)).toBe(25);
    expect(nearestRadius(1)).toBe(2);
    expect(nearestRadius(12)).toBe(10);
    expect(nearestRadius("15")).toBe(15);
    // Gleich weit entfernt: die kleinere Stufe.
    expect(nearestRadius(20)).toBe(15);
    expect(nearestRadius(7.5)).toBe(5);
  });

  it("nimmt bei unlesbaren Werten den Standard", () => {
    expect(nearestRadius(undefined)).toBe(5);
    expect(nearestRadius(null)).toBe(5);
    expect(nearestRadius("")).toBe(5);
    expect(nearestRadius("weit")).toBe(5);
    expect(nearestRadius(0)).toBe(5);
    expect(nearestRadius(-3)).toBe(5);
    expect(nearestRadius(Number.NaN)).toBe(5);
  });
});

describe("Bio", () => {
  it("erkennt „Bio“ nur als ganzes Wort", () => {
    expect(hasBioWord("Bio Vollmilch")).toBe(true);
    expect(hasBioWord("Bio-Milch 3,8 %")).toBe(true);
    expect(hasBioWord("Joghurt mild (bio)")).toBe(true);
    expect(hasBioWord("BIO Haferflocken")).toBe(true);
    expect(hasBioWord("Biotin Kapseln")).toBe(false);
    expect(hasBioWord("Biomilch")).toBe(false);
    expect(hasBioWord("Bioäpfel")).toBe(false);
    expect(hasBioWord("Antibiotikum")).toBe(false);
  });

  it("schaut in Name und Marke", () => {
    expect(isBioProduct({ name: "Vollmilch 3,8 %", brand: "REWE Bio" })).toBe(true);
    expect(isBioProduct({ name: "Vollmilch 3,8 %", brand: "Bioland" })).toBe(false);
    expect(isBioProduct({ name: "Vollmilch 3,8 %" })).toBe(false);
  });

  it("zählt das Bio-Siegel aus den Produktdaten", () => {
    expect(isBioProduct({ name: "Vollmilch 3,8 %", brand: "Andechser", labels: ["en:organic", "en:eu-organic"] })).toBe(true);
    expect(isBioProduct({ name: "Vollmilch 3,8 %", brand: "Andechser", labels: ["en:vegetarian"] })).toBe(false);
    expect(isBioProduct({ name: "Bio-Milch", labels: [] })).toBe(true);
  });
});

describe("Eigenmarke", () => {
  it("zählt nur die Markenart private_label", () => {
    expect(isPrivateLabel({ brandType: "private_label" })).toBe(true);
    expect(isPrivateLabel({ brandType: "manufacturer" })).toBe(false);
    expect(isPrivateLabel({ brandType: "unknown" })).toBe(false);
    expect(isPrivateLabel({})).toBe(false);
  });
});

describe("Höchstens 14 Tage alt", () => {
  // 09.12.2026 mittags in Deutschland
  const now = new Date("2026-12-09T12:00:00+01:00");

  it("rechnet mit dem Kalendertag in deutscher Zeit", () => {
    expect(MAX_AGE_DAYS).toBe(14);
    expect(germanCalendarDay("2026-11-24T23:30:00+00:00")).toBe(germanCalendarDay("2026-11-25"));
    expect(germanCalendarDay("2026-11-24T22:59:00+00:00")).toBe(germanCalendarDay("2026-11-24"));
    // Sommerzeit: 22:30 UTC ist schon der nächste Tag
    expect(germanCalendarDay("2026-07-01T22:30:00Z")).toBe(germanCalendarDay("2026-07-02"));
    expect(germanCalendarDay("kein Datum")).toBeUndefined();
  });

  it("lässt Beobachtungen bis 14 Kalendertage vor heute zu", () => {
    expect(isWithinDays("2026-11-25", 14, now)).toBe(true);
    expect(isWithinDays("2026-11-24", 14, now)).toBe(false);
    expect(isWithinDays("2026-11-24T23:30:00+00:00", 14, now)).toBe(true);
    expect(isWithinDays("2026-11-25T06:00:00+01:00", 14, now)).toBe(true);
    expect(isWithinDays("2026-12-09", 14, now)).toBe(true);
    expect(isWithinDays("unlesbar", 14, now)).toBe(false);
    // Kurz nach Mitternacht in Deutschland ist schon der neue Tag „heute“.
    expect(isWithinDays("2026-11-25", 14, new Date("2026-12-09T23:30:00Z"))).toBe(false);
  });

  it("lässt alte Preise weg, bevor der günstigste bestimmt wird", () => {
    const price = (id: string, value: number, observedAt: string) =>
      ({ id, retailer: "Rewe", price: value, observedAt }) as PriceObservation;
    const product = { prices: [price("old", 1.99, "2026-10-30"), price("new", 2.49, "2026-12-09")] };
    expect(withRecentPrices(product, 14, now).prices.map((item) => item.id)).toEqual(["new"]);
    const fresh = { prices: [price("new", 2.49, "2026-12-09")] };
    expect(withRecentPrices(fresh, 14, now)).toBe(fresh);
  });
});

describe("Nur Angebote", () => {
  it("zählt markierte Aktionen und Streichpreise", () => {
    expect(isOfferPrice({ price: 1, offerType: "sale" })).toBe(true);
    expect(isOfferPrice({ price: 1, offerType: "app_discount" })).toBe(true);
    expect(isOfferPrice({ price: 1, offerType: "regular", regularPrice: 1.5 })).toBe(true);
    expect(isOfferPrice({ price: 1, offerType: "regular" })).toBe(false);
    expect(isOfferPrice({ price: 1, regularPrice: 1 })).toBe(false);
    expect(isOfferPrice({ price: 1 })).toBe(false);
  });
});
