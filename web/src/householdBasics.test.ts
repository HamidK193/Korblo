import { beforeEach, describe, expect, it, vi } from "vitest";
import { browserBasicProduct, loadHouseholdBasic } from "./householdBasics";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("./supabase", () => ({ supabase: { rpc, from } }));

const category = "Drogerie & Haushalt";
const signal = new AbortController().signal;
const match = { id: "toilet-paper", basic_type: "toilet_paper_10", category };

function rpcResult(data: unknown, error: unknown = null) {
  rpc.mockReturnValue({ abortSignal: vi.fn().mockResolvedValue({ data, error }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  from.mockImplementation((table: string) => {
    const data = table === "products"
      ? { name: "Toilettenpapier", category }
      : { reference_amount: "10", reference_unit: "Rollen" };
    const query = { select: vi.fn(), eq: vi.fn(), abortSignal: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data, error: null }) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.abortSignal.mockReturnValue(query);
    return query;
  });
});

describe("Haushalts-Basics für den Browserkorb", () => {
  it("verwendet Typ-ID und echte Vergleichsmenge mit leerer Preisliste", async () => {
    rpcResult([match]);
    await expect(loadHouseholdBasic("toilet roll", category, signal)).resolves.toMatchObject({
      id: "browser-basic:toilet_paper_10", sourceProductId: "toilet_paper_10",
      name: "Toilettenpapier", packageSize: "10\u00a0Rollen", prices: []
    });
    expect(rpc).toHaveBeenCalledWith("catalog_household_items", { term: "toilet roll" });
    expect(from.mock.calls.map(([table]) => table)).toEqual(["products", "product_types"]);
  });

  it("löst den lokalen Artikel nach Neuladen anhand der Typ-ID ohne Beispielpreis auf", () => {
    expect(browserBasicProduct("kitchen_towels_4")).toMatchObject({
      id: "browser-basic:kitchen_towels_4", name: "Küchenrollen", packageSize: "4 Rollen", prices: []
    });
    expect(browserBasicProduct("milk_15")).toBeUndefined();
  });

  it("zeigt bei fehlender Funktion, fehlendem Typ oder falscher Kategorie keinen Vorschlag", async () => {
    rpcResult(null, { code: "PGRST202" });
    await expect(loadHouseholdBasic("Klopapier", "", signal)).resolves.toBeUndefined();
    rpcResult([{ ...match, basic_type: null }]);
    await expect(loadHouseholdBasic("Taschentücher", "", signal)).resolves.toBeUndefined();
    rpcResult([match]);
    await expect(loadHouseholdBasic("Klopapier", "Obst & Gemüse", signal)).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("verlangt einen weiterhin vorhandenen Produktdatensatz", async () => {
    rpcResult([match]);
    const query = { select: vi.fn(), eq: vi.fn(), abortSignal: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.abortSignal.mockReturnValue(query);
    from.mockImplementationOnce(() => query);
    await expect(loadHouseholdBasic("Klopapier", "", signal)).resolves.toBeUndefined();
  });
});
