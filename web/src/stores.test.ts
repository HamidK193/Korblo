import { afterEach, describe, expect, it, vi } from "vitest";
import { findNearestStore, loadNearbyStores, mapStoreRow, type StoreRow } from "./stores";

vi.mock("./supabase", () => ({ supabase: null }));

afterEach(() => vi.unstubAllGlobals());

const chains: [string, string[]][] = [
  ["Aldi Nord", ["Aldi Nord"]],
  ["Aldi Süd", ["Aldi", "Aldi Süd", "Aldi Sued", "Aldi Sud"]],
  ["Lidl", ["Lidl"]],
  ["Rewe", ["Rewe", "Rewe City", "Rewe Center", "Rewe to go"]],
  ["Edeka", ["Edeka", "E-Center", "E Center", "Edeka Center", "E aktiv Markt", "Edeka Xpress"]],
  ["Kaufland", ["Kaufland"]],
  ["Penny", ["Penny"]],
  ["Netto Marken-Discount", ["Netto", "Netto Marken-Discount", "Netto Marken Discount"]],
  ["Netto (Stavenhagen)", ["Netto (Stavenhagen)", "Netto Stavenhagen"]],
  ["Norma", ["Norma"]],
  ["Globus", ["Globus"]],
  ["Marktkauf", ["Marktkauf"]],
  ["nahkauf", ["nahkauf"]],
  ["tegut", ["tegut", "tegut teo"]],
  ["famila", ["famila"]],
  ["HIT", ["HIT"]],
  ["dm-drogerie markt", ["dm", "dm-drogerie markt", "dm drogerie markt", "dm drogeriemarkt"]],
  ["Rossmann", ["Rossmann", "Rossmann Drogeriemarkt"]],
  ["Müller", ["Müller", "Mueller", "Müller Drogeriemarkt", "Mueller Drogeriemarkt", "Mueller Drogerie"]],
  ["Budni", ["Budni", "Budnikowsky"]],
  ["denn's Biomarkt", ["denns", "denns Biomarkt", "denn s Biomarkt", "denn's Biomarkt"]],
  ["Alnatura", ["Alnatura", "Alnatura Super Natur Markt"]],
  ["BIO COMPANY", ["BIO COMPANY"]],
  ["basic", ["basic", "basic bio", "basic Biomarkt", "basic Bio Supermarkt"]]
];

function mockStoreLookup(tags: Record<string, string>[]) {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [{ lat: "53.08", lon: "8.8", display_name: "Bremen, Deutschland", address: { city: "Bremen" } }]
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ elements: tags.map((storeTags, index) => ({
        type: "node", id: index + 1, lat: 53.08, lon: 8.8, tags: storeTags
      })) })
    });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: vi.fn() } });
  return fetchMock;
}

const row: StoreRow = {
  id: "c0ffee00-0000-5000-8000-000000000000",
  source_ref: "way/42",
  name: "Aldi Nord",
  street: "Hauptstraße 5",
  postcode: "28195",
  city: "Bremen",
  opening_hours: "Mo-Sa 07:00-21:00",
  latitude: 53.08,
  longitude: 8.8,
  retailers: { name: "Aldi Nord" }
};

describe("stores from Supabase", () => {
  it("maps a store row like the former Overpass result", () => {
    const store = mapStoreRow(row, 53.08, 8.81);
    expect(store.id).toBe("way-42");
    expect(store.retailer).toBe("Aldi Nord");
    expect(store.address).toBe("Hauptstraße 5, 28195 Bremen");
    expect(store.openingHours).toBe("Mo-Sa 07:00-21:00");
    expect(store.distanceKm).toBeGreaterThan(0.5);
    expect(store.distanceKm).toBeLessThan(0.8);
  });

  it("falls back to readable placeholders", () => {
    const store = mapStoreRow({ ...row, street: null, postcode: null, city: null, opening_hours: null, source_ref: null }, 53.08, 8.8);
    expect(store.id).toBe(row.id);
    expect(store.address).toBe("Adresse nicht hinterlegt");
    expect(store.openingHours).toBe("Öffnungszeiten nicht hinterlegt");
  });

  it("keeps Aldi Nord and Aldi Süd apart", () => {
    const nord = mapStoreRow(row, 53.08, 8.8);
    const sued = mapStoreRow({ ...row, name: "Aldi Süd", retailers: { name: "Aldi Süd" } }, 53.08, 8.8);
    expect(findNearestStore("Aldi Süd", [nord, sued])).toBe(sued);
    expect(findNearestStore("Aldi Nord", [nord, sued])).toBe(nord);
  });
});

describe("OSM retailer aliases", () => {
  it.each(chains)("maps all brand aliases for %s", async (retailer, aliases) => {
    mockStoreLookup(aliases.map((brand) => ({ brand, name: "Filiale Innenstadt" })));
    const result = await loadNearbyStores("28195", 5);
    expect(result.stores).toHaveLength(aliases.length);
    expect(result.stores.map((store) => store.retailer)).toEqual(aliases.map(() => retailer));
  });

  it.each(chains)("maps exact store names for %s", async (retailer, aliases) => {
    mockStoreLookup(aliases.map((name) => ({ name })));
    const result = await loadNearbyStores("28195", 5);
    expect(result.stores).toHaveLength(aliases.length);
    expect(result.stores.map((store) => store.retailer)).toEqual(aliases.map(() => retailer));
  });

  it.each(chains)("matches imported %s stores using their aliases", (retailer, aliases) => {
    const stores = chains.map(([name], index) => mapStoreRow({
      ...row, id: String(index), source_ref: null, name, retailers: { name }
    }, 53.08, 8.8));
    const expected = stores.find((store) => store.retailer === retailer);
    for (const alias of aliases) expect(findNearestStore(alias, stores)).toBe(expected);
  });

  it("does not merge the two Netto chains", () => {
    const dansk = mapStoreRow({ ...row, retailers: { name: "Netto (Stavenhagen)" } }, 53.08, 8.8);
    const discount = mapStoreRow({ ...row, retailers: { name: "Netto Marken-Discount" } }, 53.08, 8.8);
    expect(findNearestStore("Netto", [dansk, discount])).toBe(discount);
    expect(findNearestStore("Netto Stavenhagen", [discount, dansk])).toBe(dansk);
  });

  it.each([
    "Bäckerei Müller", "Baeckerei Mueller", "Müller Bäckerei", "Mueller Baeckerei",
    "Müller Drogeriemarkt Bäckerei", "basic Bäckerei", "basic bio Bäckerei", "Schmidt", "Superhit"
  ])("rejects unrelated store name %s", async (name) => {
    mockStoreLookup([{ name }, { brand: name }]);
    expect((await loadNearbyStores("28195", 5)).stores).toEqual([]);
  });

  it("queries supermarket, discount, chemist and organic nodes, ways and relations", async () => {
    const fetchMock = mockStoreLookup([]);
    await loadNearbyStores("28195", 5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const request = fetchMock.mock.calls[1][1] as RequestInit;
    expect(request.method).toBe("POST");
    const query = (request.body as URLSearchParams).get("data") ?? "";
    for (const type of ["node", "way", "relation"]) {
      expect(query).toContain(`${type}["shop"~"^(supermarket|discount_supermarket|chemist|organic)$"]`);
    }
    expect(query).toContain("(around:5000,53.08,8.8)");
  });
});
