import { describe, expect, it } from "vitest";
import type { ListPlan, PlanItem } from "./listPlan";
import type { GroceryProduct } from "./data";
import { byCategory, loadChecked, loadFavorites, saveChecked, saveFavorites, toggleChecked, toggleFavorite, tripSummary } from "./shopping";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } };
}

const product = (id: string, category: string) => ({ id, category, name: id, prices: [] }) as unknown as GroceryProduct;
const item = (id: string, category: string, lineTotal?: number): PlanItem => ({ productId: id, quantity: 1, product: product(id, category), lineTotal });

describe("Favoriten", () => {
  it("schaltet um, neueste zuerst", () => {
    expect(toggleFavorite(["a"], "b")).toEqual(["b", "a"]);
    expect(toggleFavorite(["b", "a"], "b")).toEqual(["a"]);
  });

  it("speichert und übersteht kaputte Daten", () => {
    const store = memoryStore();
    saveFavorites(["a", "b"], store);
    expect(loadFavorites(store)).toEqual(["a", "b"]);
    expect(loadFavorites(memoryStore({ "korblo-favorites-v1": "kaputt" }))).toEqual([]);
  });
});

describe("Einkaufsmodus", () => {
  it("hakt je Korb ab und speichert nur Körbe mit Haken", () => {
    let checked = toggleChecked({}, "browser", "milch");
    checked = toggleChecked(checked, "liste-2", "brot");
    checked = toggleChecked(checked, "liste-2", "brot");
    expect(checked).toEqual({ browser: ["milch"], "liste-2": [] });
    const store = memoryStore();
    saveChecked(checked, store);
    expect(loadChecked(store)).toEqual({ browser: ["milch"] });
  });

  it("ordnet nach Kategorie, Unbekanntes zuletzt", () => {
    const groups = byCategory([item("x", "Unbekannt"), item("b", "Brot"), item("m", "Molkerei")], ["Molkerei", "Brot", "Sonstiges"]);
    expect(groups.map((group) => group.category)).toEqual(["Molkerei", "Brot", "Sonstiges"]);
  });

  it("fasst den Einkauf aus den abgehakten Artikeln zusammen", () => {
    const plan = { items: [item("a", "Brot", 1.5), item("b", "Brot"), item("c", "Brot", 2)], storeIds: ["lidl"] } as unknown as ListPlan;
    expect(tripSummary(plan, ["a", "b"])).toEqual({ itemCount: 2, total: 1.5, unpricedCount: 1, storeIds: ["lidl"] });
  });
});
