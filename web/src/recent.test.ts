import { describe, expect, it } from "vitest";
import {
  MAX_RECENT_PRODUCTS,
  loadRecentProducts,
  loadRecentSearches,
  loadViewMode,
  pushRecent,
  saveRecentProducts,
  saveViewMode,
  sameTerm
} from "./recent";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => { data[key] = value; }
  };
}

describe("zuletzt angesehen und gesucht", () => {
  it("stellt den neuesten Eintrag nach vorn und entfernt Doppelte", () => {
    expect(pushRecent(["a", "b", "c"], "b", 12)).toEqual(["b", "a", "c"]);
  });

  it("begrenzt die Länge", () => {
    const list = Array.from({ length: MAX_RECENT_PRODUCTS }, (_, index) => `p${index}`);
    const next = pushRecent(list, "neu", MAX_RECENT_PRODUCTS);
    expect(next).toHaveLength(MAX_RECENT_PRODUCTS);
    expect(next[0]).toBe("neu");
    expect(next).not.toContain(`p${MAX_RECENT_PRODUCTS - 1}`);
  });

  it("zählt Suchwörter ohne Groß- und Kleinschreibung als gleich", () => {
    expect(pushRecent(["milch", "brot"], "Milch", 8, sameTerm)).toEqual(["Milch", "brot"]);
  });

  it("liest und schreibt Produkte und übersteht kaputte Daten", () => {
    const store = memoryStore();
    saveRecentProducts(["a", "b"], store);
    expect(loadRecentProducts(store)).toEqual(["a", "b"]);
    expect(loadRecentSearches(memoryStore({ "korblo-recent-searches-v1": "{kaputt" }))).toEqual([]);
    expect(loadRecentSearches(memoryStore({ "korblo-recent-searches-v1": "[1, \"milch\", \"\"]" }))).toEqual(["milch"]);
  });

  it("merkt sich Kacheln oder Liste, Standard sind Kacheln", () => {
    const store = memoryStore();
    expect(loadViewMode(store)).toBe("grid");
    saveViewMode("list", store);
    expect(loadViewMode(store)).toBe("list");
  });
});
