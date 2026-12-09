import { describe, expect, it } from "vitest";
import { looseProducePhoto, openFoodFactsCredit } from "./productImages";

const fruit = "Obst & Gemüse";

describe("photos of loose produce", () => {
  it.each([
    ["Bio Bananen lose", fruit, "1 kg"],
    ["Chiquita Bananen", fruit, "1 kg"],
    ["Äpfel Gala", fruit, "1 kg"],
    ["Rispentomaten", fruit, "500 g"],
    ["Speisekartoffeln vorwiegend festkochend", fruit, "2,5 kg"],
    ["Möhren Beutel", fruit, "1 kg"],
    ["Eier aus Bodenhaltung", "Milch, Molkerei & Eier", "10 Stück"],
    ["Bio Freilandeier", "Milch, Molkerei & Eier", "6 Stück"]
  ])("shows a photo for %s", (name, category, packageSize) => {
    expect(looseProducePhoto({ name, category, packageSize })).toMatch(/^https:\/\/images\.unsplash\.com\//);
  });

  it.each([
    ["albi Apfel Direktsaft", "Getränke", "1 l"],
    ["albi Banane", fruit, "1000 ml"],
    ["albi Mango-Maracuja-Orange", fruit, "1 l"],
    ["Granatapfel", fruit, "1 Stück"],
    ["Süßkartoffeln", fruit, "1 kg"],
    ["Tafeltrauben hell kernlos", fruit, "500 g"],
    ["Granny Smith Äpfel", fruit, "1 kg"],
    ["Basmati Reis", "Kochen & Backen", "1 kg"],
    ["EIS Mövenpick Maple Walnuss", "Tiefkühl", "433 g"],
    ["Bananenchips", "Süßes & Snacks", "200 g"],
    ["Tomatenmark", fruit, "200 g"],
    ["Eierlikör", "Milch, Molkerei & Eier", "0,7 l"],
    ["Barilla Pesto alla Genovese", "Kochen & Backen", "190 g"],
    ["5,0 Original Bier", "Getränke", "500 ml"]
  ])("shows no stock photo for %s", (name, category, packageSize) => {
    expect(looseProducePhoto({ name, category, packageSize })).toBeUndefined();
  });
});

describe("Open Food Facts photo credit", () => {
  it("derives the product page from the image path", () => {
    expect(openFoodFactsCredit("https://images.openfoodfacts.org/images/products/400/054/000/0108/front_de.273.400.jpg")).toEqual({
      attribution: "Open Food Facts contributors",
      source_page: "https://world.openfoodfacts.org/product/4000540000108",
      license: "CC BY-SA 3.0",
      license_url: "https://creativecommons.org/licenses/by-sa/3.0/"
    });
    expect(openFoodFactsCredit("https://example.com/haribo.png")).toBeUndefined();
  });
});
