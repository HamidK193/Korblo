import { describe, expect, it } from "vitest";
import { mapStartPage, startQueryKey } from "./startPage";
import sample from "./startPage.sample.json";

describe("Start-RPC start_page", () => {
  const page = mapStartPage(sample);

  it("macht aus Artikeln Karten mit genau einem Preis", () => {
    const [item] = page.offers;
    expect(item.product.id).toBe(sample.rows.offers[0].product_id);
    expect(item.product.imageUrl).toBe(sample.rows.offers[0].image_thumb_url);
    expect(item.product.packageSize).toBe("500 g");
    expect(item.price).toMatchObject({ price: 4.49, regularPrice: 5.79, chainId: "netto", retailer: "Netto", offerType: "sale" });
    expect(item.product.prices).toEqual([item.price]);
  });

  it("zeigt in der Kachel nur Standardketten, nach Entfernung", () => {
    expect(page.chains.map((chain) => chain.chainId)).toEqual(["aldi", "lidl"]);
  });

  it("Basics: Vergleichspreis, umgerechnet nur bei abweichender Packung", () => {
    const [basic] = page.basics;
    expect(basic.basic.id).toBe("butter_250");
    expect(basic.price).toBe(1.79);
    expect(basic.best.packagePrice).toBeUndefined();
    expect(basic.imageKind).toBe("ai_packshot");
    expect(mapStartPage({ rows: { basics: [{ ...sample.rows.basics[0], image_kind: "produce" }] } }).basics[0].imageKind).toBe("produce");
    const converted = mapStartPage({ rows: { basics: [{ ...sample.rows.basics[0], converted: true, price: 2.29, comparable_price: 1.15 }] } });
    expect(converted.basics[0].best.packagePrice).toBe(2.29);
  });

  it("Kategorie-Reihen tragen die Titel von Start", () => {
    expect(page.categories[0]).toMatchObject({ categoryId: "Milch, Molkerei & Eier", title: "Molkerei" });
  });

  it("lässt Artikel ohne Bild weg", () => {
    const none = mapStartPage({ rows: { offers: [{ ...sample.rows.offers[0], image_thumb_url: null, image_url: null }] } });
    expect(none.offers).toEqual([]);
  });

  it("Schlüssel nur mit gerundeter Mitte", () => {
    expect(startQueryKey({ center: { lat: 48.71234, lon: 8.80456 }, radiusKm: 5, chains: ["lidl", "aldi"], includeApp: false }))
      .toBe("48.71|8.80|5|aldi,lidl|0");
  });
});
