import { describe, expect, it } from "vitest";
import { packComparison } from "./packSizes";

describe("packComparison", () => {
  it("compares by price when packs match", () => {
    expect(packComparison([
      { price: 0.79, unitPrice: 1.58, unit: "l" },
      { price: 0.89, unitPrice: 1.78, unit: "l" }
    ])).toBe("price");
  });

  it("compares by unit price for a bottle against a crate", () => {
    expect(packComparison([
      { price: 0.79, unitPrice: 1.58, unit: "l" },
      { price: 9.99, unitPrice: 1.0, unit: "l" }
    ])).toBe("unit");
  });

  it("only warns when a unit price is missing", () => {
    expect(packComparison([
      { price: 0.79, unitPrice: 1.58, unit: "l" },
      { price: 9.99, unitPrice: 1.0, unit: "l" },
      { price: 3.99 }
    ])).toBe("mixed");
  });

  it("keeps price order without unit prices", () => {
    expect(packComparison([{ price: 1 }, { price: 2 }])).toBe("price");
  });
});
