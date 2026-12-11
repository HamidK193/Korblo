import { describe, expect, it } from "vitest";
import { openFoodFactsCredit } from "./productImages";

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
