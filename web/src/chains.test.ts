import { describe, expect, it } from "vitest";
import cases from "../../data/fixtures/chain-cases.json";
import swiftTable from "../../ios/Packages/PreisfuchsKit/Sources/PreisfuchsDomain/Chains.swift?raw";
import { chainForRetailer, chainTable, chains, knownChainForRetailer, normalizeRetailerName, resolveChain } from "./chains";

describe("data/chains.json", () => {
  it("lists the nine standard chains in the app order", () => {
    expect(chains.map((chain) => chain.id)).toEqual(["lidl", "aldi_nord", "aldi", "rewe", "edeka", "kaufland", "penny", "netto", "norma"]);
    expect(chains.map((chain) => chain.name)).toEqual(["Lidl", "Aldi Nord", "Aldi Süd", "Rewe", "Edeka", "Kaufland", "Penny", "Netto", "Norma"]);
  });

  it("has unique ids and normalized aliases that belong to one chain only", () => {
    expect(new Set(chainTable.map((chain) => chain.id)).size).toBe(chainTable.length);
    const aliases = chainTable.flatMap((chain) => chain.aliases);
    expect(new Set(aliases).size).toBe(aliases.length);
    for (const alias of aliases) expect(normalizeRetailerName(alias)).toBe(alias);
    // Ohne Zusatz ist offen, welche Aldi- oder Netto-Kette gemeint ist (docs/KETTEN.md).
    expect(aliases).not.toContain("aldi");
    expect(aliases).not.toContain("netto");
  });

  it("is the same table as the iPhone app (Chains.swift)", () => {
    const entries = [...swiftTable.matchAll(/RetailerChain\(\s*id: "([^"]+)", name: "([^"]+)", retailerID: "([^"]+)", retailerName: "([^"]+)",\s*isStandard: (true|false), aliases: \[([^\]]*)\](?:, wholeNameOnly: (true|false))?(?:, wikidata: \[([^\]]*)\])?\s*\)/g)];
    const list = (value: string | undefined) => [...(value ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(entries.map((match) => ({
      id: match[1], name: match[2], retailerId: match[3], retailerName: match[4], standard: match[5] === "true",
      aliases: list(match[6]), wholeNameOnly: match[7] === "true", wikidata: list(match[8])
    }))).toEqual(chainTable.map((chain) => ({
      id: chain.id, name: chain.name, retailerId: chain.retailerId, retailerName: chain.retailerName, standard: chain.standard,
      aliases: chain.aliases, wholeNameOnly: chain.wholeNameOnly === true, wikidata: chain.wikidata ?? []
    })));
  });
});

describe("chain detection (data/fixtures/chain-cases.json, same cases on Android and iPhone)", () => {
  it.each(cases.cases)("$retailer → $chain / $standard", ({ retailer, chain, standard }) => {
    expect(knownChainForRetailer(retailer)?.id ?? null).toBe(chain);
    expect(chainForRetailer(retailer) ?? null).toBe(standard);
  });
});

describe("resolveChain", () => {
  it("finds a chain from its display name or retailer name", () => {
    expect(resolveChain("Netto")).toBe("netto");
    expect(resolveChain("Netto Marken-Discount")).toBe("netto");
    expect(resolveChain("ALDI SÜD")).toBe("aldi");
    expect(resolveChain("Aldi Nord")).toBe("aldi_nord");
  });

  it("leaves unknown retailers without a chain", () => {
    expect(resolveChain("Feinkost Meier")).toBeUndefined();
    expect(resolveChain("Netto (Stavenhagen)")).toBeUndefined();
    expect(resolveChain(undefined)).toBeUndefined();
  });
});
