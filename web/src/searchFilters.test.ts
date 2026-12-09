import { describe, expect, it } from "vitest";
import { DEFAULT_RADIUS_KM, RADIUS_OPTIONS, hasBioWord, isBioProduct, isOfferPrice, nearestRadius } from "./searchFilters";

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
