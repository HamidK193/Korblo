import { describe, expect, it } from "vitest";
import { chains } from "./chains";
import { CHAIN_BADGES, parseChainLogos } from "./chainLogos";

describe("parseChainLogos", () => {
  it("übernimmt nur bekannte Ketten mit https-Adresse", () => {
    const logos = parseChainLogos([
      { chain_id: "lidl", logo_url: "https://example.org/logos/lidl.png" },
      { chain_id: "rewe", logo_url: "http://example.org/logos/rewe.png" },
      { chain_id: "dm", logo_url: "https://example.org/logos/dm.png" },
      { chain_id: 5, logo_url: "https://example.org/x.png" },
      null
    ]);
    expect(logos && [...logos]).toEqual([["lidl", "https://example.org/logos/lidl.png"]]);
  });

  it("gibt ohne Liste undefined zurück", () => {
    expect(parseChainLogos(null)).toBeUndefined();
    expect(parseChainLogos({ chain_id: "lidl" })).toBeUndefined();
  });
});

describe("CHAIN_BADGES", () => {
  it("hat für jede Standardkette ein Kürzel von höchstens 2 Zeichen", () => {
    for (const chain of chains) {
      const badge = CHAIN_BADGES[chain.id];
      expect(badge, chain.id).toBeDefined();
      expect(badge.short.length).toBeLessThanOrEqual(2);
    }
  });
});
