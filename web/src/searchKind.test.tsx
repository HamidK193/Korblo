import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductCard } from "./ProductCard";
import type { GroceryProduct } from "./data";

const product: GroceryProduct = {
  id: "article:festmahl",
  name: "Festmahl",
  brand: "Beispiel",
  category: "Tierbedarf",
  productType: "Katze",
  packageSize: "85 g",
  symbolName: "",
  prices: []
};

function card(changes: Partial<GroceryProduct>, catalogResult?: "text" | "barcode", row = false) {
  return renderToStaticMarkup(<ProductCard
    product={{ ...product, ...changes }}
    catalogResult={catalogResult}
    row={row}
    quantity={0}
    onSelect={() => undefined}
    onAdd={() => undefined}
    onQuantity={() => undefined}
  />);
}

describe("Belegte Produktart in der Suchkarte", () => {
  it.each([
    ["cat_wet", "Nassfutter"],
    ["cat_dry", "Trockenfutter"],
    ["cat_snack", "Katzensnack"],
    ["cat_supplement", "Ergänzungsfutter"],
    ["water_still", "Still"],
    ["water_medium", "Medium"],
    ["water_sparkling", "Sprudel"],
    ["water_flavoured", "Mit Geschmack"],
    ["chocolate_tablet", "Tafelschokolade"],
    ["chocolate_praline", "Pralinen"],
    ["chocolate_bar", "Schokoriegel"]
  ])("bildet %s auf %s ab und behält Marke und Packung", (searchKind, label) => {
    const html = card({ searchKind }, "text");
    expect(html).toContain(`class="search-subtype">${label}</span>`);
    expect(html).toContain("Beispiel Festmahl");
    // Kachel: Produktart in der Packungszeile neben der Größe (docs/UX_V3_EINFACH.md, feste Fächer).
    expect(html).toContain(`<span class="p-card-pack"><span class="p-card-size">85 g</span> · <span class="search-subtype">${label}</span></span>`);
    // Listenzeile wie bisher: Größe im Namen, Produktart darunter.
    expect(card({ searchKind }, "text", true)).toContain(`85 g</span></span><span class="search-subtype">${label}</span>`);
  });

  it.each([undefined, null, "unbekannt"])("zeigt bei %s den bisherigen Untertitel", (searchKind) => {
    expect(card({ searchKind }, "text")).toContain('class="search-subtype">Katze</span>');
  });

  it("wiederholt die Produktart im Namen nicht", () => {
    const html = card({ name: "Festmahl NASSFUTTER", searchKind: "cat_wet" }, "text");
    expect(html).toContain("Festmahl NASSFUTTER");
    expect(html).not.toContain("search-subtype");
  });

  it("belässt exakte Barcodes und Karten außerhalb der Textsuche bei ihrer bisherigen Darstellung", () => {
    expect(card({ searchKind: "cat_wet" }, "barcode")).toContain('class="search-subtype">Katze</span>');
    expect(card({ searchKind: "cat_wet" })).not.toContain("search-subtype");
  });
});
