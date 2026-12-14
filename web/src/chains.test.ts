import { describe, expect, it } from "vitest";
import cases from "../../data/fixtures/chain-cases.json";
import swiftTable from "../../ios/Packages/PreisfuchsKit/Sources/PreisfuchsDomain/Chains.swift?raw";
import {
  chainForRetailer, chainForStoredId, chainMemberForRetailer, chainTable, chains, knownChainForRetailer,
  normalizeRetailerName, resolveChain, retailerLabel, retailerNameForWikidata
} from "./chains";

describe("data/chains.json", () => {
  it("lists the ten standard chains in the app order", () => {
    expect(chains.map((chain) => chain.id)).toEqual(["lidl", "aldi_nord", "aldi", "rewe", "edeka", "kaufland", "penny", "netto", "norma", "combi"]);
    expect(chains.map((chain) => chain.name)).toEqual(["Lidl", "Aldi Nord", "Aldi Süd", "Rewe", "Edeka", "Kaufland", "Penny", "Netto", "Norma", "Combi"]);
  });

  it("has unique ids and normalized aliases that belong to one chain or company only", () => {
    expect(new Set(chainTable.map((chain) => chain.id)).size).toBe(chainTable.length);
    const aliases = chainTable.flatMap((chain) => [...chain.aliases, ...(chain.members ?? []).flatMap((member) => member.aliases)]);
    expect(new Set(aliases).size).toBe(aliases.length);
    for (const alias of aliases) expect(normalizeRetailerName(alias)).toBe(alias);
    // Ohne Zusatz ist offen, welche Aldi-Kette gemeint ist; „Netto“ allein ist Netto (docs/KETTEN.md).
    expect(aliases).not.toContain("aldi");
    expect(chainTable.find((chain) => chain.aliases.includes("netto"))?.id).toBe("netto");
  });

  it("keeps a retailer id either on the chain or on each of its companies", () => {
    for (const chain of chainTable) {
      if (chain.members?.length) {
        expect(chain.retailerId).toBeUndefined();
        expect(chain.wikidata).toBeUndefined();
      } else {
        expect(chain.retailerId && chain.retailerName).toBeTruthy();
      }
    }
    const ids = chainTable.flatMap((chain) => chain.members?.map((member) => member.retailerId) ?? [chain.retailerId]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(chainTable.find((chain) => chain.id === "netto")?.members?.map((member) => member.retailerId)).toEqual(["netto_md", "netto_dansk"]);
  });

  it("is the same table as the iPhone app (Chains.swift)", () => {
    expect(swiftChains(swiftTable)).toEqual(chainTable.map((chain) => ({
      id: chain.id, name: chain.name, retailerId: chain.retailerId ?? null, retailerName: chain.retailerName ?? null,
      standard: chain.standard, aliases: chain.aliases, wholeNameOnly: chain.wholeNameOnly === true, wikidata: chain.wikidata ?? [],
      members: (chain.members ?? []).map((member) => ({
        retailerId: member.retailerId, retailerName: member.retailerName, aliases: member.aliases, wikidata: member.wikidata ?? []
      }))
    })));
  });
});

describe("chain detection (data/fixtures/chain-cases.json, same cases on Android and iPhone)", () => {
  const all: { retailer: string; chain: string | null; member?: string | null; standard: string | null }[] = cases.cases;
  it.each(all)("$retailer → $chain / $standard", ({ retailer, chain, member, standard }) => {
    expect(knownChainForRetailer(retailer)?.id ?? null).toBe(chain);
    expect(chainMemberForRetailer(retailer) ?? null).toBe(member ?? null);
    expect(chainForRetailer(retailer) ?? null).toBe(standard);
  });
});

describe("Netto: two companies, one chain (docs/KETTEN.md, „Umkreis je Händler“)", () => {
  it("shows both as Netto and keeps the company for the radius", () => {
    expect(retailerLabel("Netto (Stavenhagen)")).toBe("Netto");
    expect(retailerLabel("Netto Marken-Discount")).toBe("Netto");
    expect(chainMemberForRetailer("Netto (Stavenhagen)")).toBe("netto_dansk");
    expect(chainMemberForRetailer("Netto Marken-Discount")).toBe("netto_md");
    expect(chainMemberForRetailer("Netto")).toBeUndefined();
    expect(chainMemberForRetailer("Lidl")).toBeUndefined();
  });

  it("keeps stored ids working and finds a company from OpenStreetMap wikidata", () => {
    expect(chainForStoredId("netto")).toBe("netto");
    expect(chainForStoredId("netto_dansk")).toBe("netto");
    expect(chainForStoredId("netto_md")).toBe("netto");
    expect(chainForStoredId("aldi_sued")).toBe("aldi");
    expect(chainForStoredId("dm")).toBeUndefined();
    expect(chainForStoredId(42)).toBeUndefined();
    expect(retailerNameForWikidata("Q552652")).toBe("Netto (Stavenhagen)");
    expect(retailerNameForWikidata("Q879858")).toBe("Netto Marken-Discount");
    expect(retailerNameForWikidata("Q151954")).toBe("Lidl");
    expect(retailerNameForWikidata("Q1")).toBeUndefined();
  });
});

describe("resolveChain", () => {
  it("finds a chain from its display name or retailer name", () => {
    expect(resolveChain("Netto")).toBe("netto");
    expect(resolveChain("Netto Marken-Discount")).toBe("netto");
    expect(resolveChain("Netto (Stavenhagen)")).toBe("netto");
    expect(resolveChain("ALDI SÜD")).toBe("aldi");
    expect(resolveChain("Aldi Nord")).toBe("aldi_nord");
  });

  it("leaves unknown retailers without a chain", () => {
    expect(resolveChain("Feinkost Meier")).toBeUndefined();
    expect(resolveChain("Aldi")).toBeUndefined();
    expect(resolveChain(undefined)).toBeUndefined();
  });
});

// Einträge aus Chains.swift: je `RetailerChain(…)` die Felder, darin die `ChainMember(…)` einer Kette mit Händlern.
function swiftChains(source: string) {
  const body = source.slice(source.indexOf("public static let all"));
  const calls = (text: string, name: string) => {
    const found: string[] = [];
    let index = text.indexOf(`${name}(`);
    while (index >= 0) {
      let depth = 0;
      let end = index + name.length;
      for (; end < text.length; end += 1) {
        if (text[end] === "(") depth += 1;
        if (text[end] === ")" && --depth === 0) break;
      }
      found.push(text.slice(index + name.length + 1, end));
      index = text.indexOf(`${name}(`, end);
    }
    return found;
  };
  const text = (value: string, field: string) => value.match(new RegExp(`\\b${field}: "([^"]+)"`))?.[1] ?? null;
  const list = (value: string, field: string) =>
    [...(value.match(new RegExp(`\\b${field}: \\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  return calls(body.slice(0, body.indexOf("public static let standard")), "RetailerChain").map((call) => {
    const membersAt = call.indexOf("members:");
    const own = membersAt >= 0 ? call.slice(0, membersAt) : call;
    return {
      id: text(own, "id"), name: text(own, "name"), retailerId: text(own, "retailerID"), retailerName: text(own, "retailerName"),
      standard: /isStandard: true/.test(own), aliases: list(own, "aliases"), wholeNameOnly: /wholeNameOnly: true/.test(own),
      wikidata: list(own, "wikidata"),
      members: membersAt >= 0
        ? calls(call.slice(membersAt), "ChainMember").map((member) => ({
          retailerId: text(member, "retailerID"), retailerName: text(member, "retailerName"),
          aliases: list(member, "aliases"), wikidata: list(member, "wikidata")
        }))
        : []
    };
  });
}
