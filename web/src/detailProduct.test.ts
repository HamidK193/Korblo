import { describe, expect, it } from "vitest";
import type { GroceryProduct } from "./data";
import { detailCartId, resolveDetailProduct } from "./detailProduct";

const preview: GroceryProduct = {
  id: "mineralwasser",
  articleId: "naturell",
  name: "Mineralwasser Gerolsteiner Naturell",
  category: "Getränke",
  packageSize: "12 × 1 l",
  symbolName: "",
  imageUrl: "https://example.test/naturell-thumb.png",
  prices: []
};

describe("Produktdialog von der Startkarte", () => {
  it("behält die Vorschau, bis der exakte Artikel verfügbar ist", () => {
    const sprudel = { ...preview, articleId: "sprudel" };
    expect(resolveDetailProduct([sprudel], preview.id, preview)).toBe(preview);
  });

  it("übernimmt den exakten Detailartikel auch ohne Bild und Preis", () => {
    const article = { ...preview, id: "article:naturell", imageUrl: undefined };
    expect(resolveDetailProduct([article], preview.id, preview)).toBe(article);
  });
});

describe("Menge im Produktblatt einer Startkarte", () => {
  it("ändert die Menge der Karten-ID, wenn der Eckknopf sie hineingelegt hat", () => {
    expect(detailCartId({ mineralwasser: 2 }, "mineralwasser", "article:naturell")).toBe("mineralwasser");
  });

  it("nutzt sonst die ID des aufgelösten Artikels", () => {
    expect(detailCartId({}, "mineralwasser", "article:naturell")).toBe("article:naturell");
    expect(detailCartId({ "article:naturell": 1 }, "mineralwasser", "article:naturell")).toBe("article:naturell");
  });
});
