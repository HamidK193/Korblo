import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductCard } from "./ProductCard";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";

// Angebote auf Produktkarten einheitlich (docs/UX_V3_EINFACH.md): Angebotsfeld oben links auf dem Bild,
// Preis in einer Zeile ohne Fläche, feste Fächer Name · Packung · Preis · Fuß; Listenzeilen unverändert.

const pepsi: GroceryProduct = { id: "pepsi", name: "Pepsi", category: "Getränke", packageSize: "1,25 l", symbolName: "", prices: [] };
const base: PriceWithStore = {
  id: "p", retailer: "Lidl", storeLocation: "", price: 1.49, observedAt: "2026-12-18", source: "Prospekt", sourceDetail: "Test", confidence: 1, chainId: "lidl"
};
const sale: PriceWithStore = { ...base, regularPrice: 2.49, offerType: "sale" };

const noop = () => undefined;
const html = (price?: PriceWithStore, options: { row?: boolean; product?: GroceryProduct } = {}) => renderToStaticMarkup(
  <ProductCard product={options.product ?? pepsi} price={price} quantity={0} row={options.row} onSelect={noop} onAdd={noop} onQuantity={noop} />
);
const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("Angebot auf der Kachel", () => {
  it("setzt das Angebotsfeld aufs Bild, nicht ins Preisfach, und lässt die rosa Fläche weg", () => {
    const card = html(sale);
    expect(card).toContain('<span class="p-card-deal"><span class="sr-only">Rabatt </span>−40 %</span>');
    expect(card).not.toContain("price-with-offer");
    expect(card).not.toContain("offer-badge");
    const price = card.slice(card.indexOf('class="p-card-price"'), card.indexOf("p-card-deal"));
    expect(price).toContain('class="price price-md price-offer"');
    expect(price).toContain("<del><span class=\"sr-only\">statt </span>2,49 €</del>");
  });

  it("zeigt „Angebot“ ohne Normalpreis und ohne Angebot kein Feld", () => {
    expect(html({ ...base, offerType: "sale" })).toContain('<span class="p-card-deal">Angebot</span>');
    const regular = html(base);
    expect(regular).not.toContain("p-card-deal");
    expect(regular).toContain('class="price price-md price-deal"');
  });

  it("liest wie bisher: Name, Packung, Preis statt Normalpreis, Rabatt, Kette, Datum", () => {
    const card = html(sale);
    expect(text(card.slice(card.indexOf('class="p-card-title"') - 4))).toMatch(/^Pepsi 1,25 l 1,49 € statt 2,49 € Rabatt −40 % .*Lidl \d{2}\.\d{2}\.\d{2} /);
  });

  it("hat feste Fächer: Packung eigene Zeile, auch leer; ohne Preis „Noch kein Preis“", () => {
    expect(html(sale)).toContain('<span class="p-card-title-text">Pepsi</span><span class="p-card-pack"><span class="p-card-size">1,25 l</span></span>');
    expect(html(undefined, { product: { ...pepsi, packageSize: "" } })).toContain('<span class="p-card-pack"> </span>');
    const missing = html(undefined);
    expect(missing).toContain('<p class="p-card-missing">Noch kein Preis</p>');
    expect(missing).not.toContain("in deiner Nähe");
  });

  it("zeigt „Demo“ im Fuß bei Demo-Preisen", () => {
    const foot = (markup: string) => markup.slice(markup.indexOf('class="card-meta"'));
    expect(foot(html({ ...sale, source: "Demo-Daten" }))).toContain('<span class="tag tag-demo">Demo</span>');
    expect(html(sale)).not.toContain("tag-demo");
  });

  it("lässt Listenzeilen unverändert", () => {
    const row = html(sale, { row: true });
    expect(row).toContain('class="price-with-offer"');
    expect(row).toContain('class="offer-badge"');
    expect(row).not.toContain("p-card-deal");
    expect(row).not.toContain("p-card-pack");
    expect(html(undefined, { row: true })).toContain("Noch kein Preis in deiner Nähe");
  });
});
