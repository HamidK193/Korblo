import { describe, expect, it } from "vitest";
import { resolveChain } from "./chains";

describe("resolveChain", () => {
  it("finds a chain from its display name or retailer name", () => {
    expect(resolveChain("Netto")).toBe("netto");
    expect(resolveChain("Netto Marken-Discount")).toBe("netto");
    expect(resolveChain("ALDI SÜD")).toBe("aldi");
    expect(resolveChain("Aldi Nord")).toBe("aldi_nord");
  });

  it("leaves unknown retailers without a chain", () => {
    expect(resolveChain("Feinkost Meier")).toBeUndefined();
    expect(resolveChain(undefined)).toBeUndefined();
  });
});
