import { describe, expect, it } from "vitest";
import { cleanDisplayName, displayTitle, offerTitle, productTitle, tileLines } from "./productTitle";

describe("product titles", () => {
  it("does not repeat the brand when the name already contains it", () => {
    expect(productTitle({ brand: "Ehrmann", name: "Ehrmann Almighurt" })).toBe("Ehrmann Almighurt");
    expect(productTitle({ brand: "müller", name: "Müller Joghurt" })).toBe("Müller Joghurt");
    expect(productTitle({ brand: "MILKA", name: "Alpenmilch Schokolade von Milka" })).toBe("Alpenmilch Schokolade von Milka");
    expect(productTitle({ brand: "albi", name: "albi Apfel Direktsaft" })).toBe("albi Apfel Direktsaft");
  });

  it("prepends the brand when the name does not contain it as a word", () => {
    expect(productTitle({ brand: "Weihenstephan", name: "H-Milch 1,5 %" })).toBe("Weihenstephan H-Milch 1,5 %");
    expect(productTitle({ brand: "Ja", name: "Jasmin Reis" })).toBe("Ja Jasmin Reis");
    expect(productTitle({ brand: undefined, name: " Bananen " })).toBe("Bananen");
  });

  it("strips a trailing price fragment together with the size before it", () => {
    expect(cleanDisplayName("LYTTOS YOGRI nach griechischer Art 1kg 2.19€")).toBe("LYTTOS YOGRI nach griechischer Art");
    expect(cleanDisplayName("Butter 250 g - 1,99 EUR")).toBe("Butter");
    expect(cleanDisplayName("Kaffee € 4,99")).toBe("Kaffee");
    expect(cleanDisplayName("_Muffins von Kathi")).toBe("Muffins von Kathi");
  });

  it("drops a trailing size only when it repeats the package size", () => {
    expect(cleanDisplayName("funny-frisch Chipsfrisch Oriental 175 g", "175 g")).toBe("funny-frisch Chipsfrisch Oriental");
    expect(cleanDisplayName("Coca-Cola 1,25l", "1,25 l")).toBe("Coca-Cola");
    expect(cleanDisplayName("Pils 0,5 l", "6 × 0,5 l")).toBe("Pils 0,5 l");
    expect(cleanDisplayName("H-Milch 1,5 %", "1 l")).toBe("H-Milch 1,5 %");
  });

  it("never returns an empty title", () => {
    expect(cleanDisplayName("2,19 €")).toBe("2,19 €");
    expect(displayTitle({ brand: "LYTTOS", name: "LYTTOS YOGRI nach griechischer Art 1kg 2.19€", packageSize: "1000 g" }))
      .toBe("LYTTOS YOGRI nach griechischer Art");
  });

  it("names the article whose price a bundle card shows", () => {
    const bundle = { name: "Milbona Magerquark", packageSize: "500 g", articleId: "a" };
    expect(offerTitle(bundle, { productName: "K-Classic Magerquark 500 g", articleId: "c" })).toBe("K-Classic Magerquark");
    expect(offerTitle(bundle, { productName: "Milbona Magerquark", articleId: "a" })).toBe("Milbona Magerquark");
    expect(offerTitle({ ...bundle, basicType: true }, { productName: "ja! Quark", articleId: "b" })).toBe("Milbona Magerquark");
    expect(displayTitle({ brand: "Ben &amp; Jerry&#39;s", name: "Half Baked" })).toBe("Ben & Jerry's Half Baked");
  });

  it("splits brand, name and pack for the text tile", () => {
    expect(tileLines({ brand: "Müller", name: "Müller Joghurt mit der Ecke Schoko Flakes 150g", packageSize: "150 g" }))
      .toEqual({ brand: "Müller", name: "Joghurt mit der Ecke Schoko Flakes", packageSize: "150\u00a0g" });
    expect(tileLines({ brand: "Müllermilch", name: "Müller Joghurt", packageSize: "" }))
      .toEqual({ brand: "Müllermilch", name: "Müller Joghurt", packageSize: undefined });
    expect(tileLines({ brand: "Beck's", name: "Beck's", packageSize: "20 x 0,5 l" }).name).toBe("Beck's");
    expect(tileLines({ brand: "Landliebe", name: "Butter Landliebe", packageSize: "250 g" }).name).toBe("Butter");
    expect(tileLines({ brand: "Gut & Günstig", name: "Eier gut & günstig, 10 Stück", packageSize: "" }).name).toBe("Eier, 10 Stück");
  });
});
