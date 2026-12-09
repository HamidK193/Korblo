import { describe, expect, it } from "vitest";
import { foldText, matchingCategory, searchItems, searchWords } from "./searchWords";

type Item = { name: string; category: string };
const items: Item[] = [
  { name: "Landliebe Butter", category: "Milch, Molkerei & Eier" },
  { name: "Weidemilch 3,5 % 1 l", category: "Milch, Molkerei & Eier" },
  { name: "Milka Alpenmilch Schokolade", category: "Süßes & Snacks" },
  { name: "Milch 1,5 % fettarm", category: "Milch, Molkerei & Eier" },
  { name: "Kölln Müsli Schoko", category: "Frühstück" },
  { name: "Rucola", category: "Obst & Gemüse" },
  { name: "Joghurt mild", category: "Milch, Molkerei & Eier" }
];
const names = (query: string) => searchItems(items, query, (item) => item.name).items.map((item) => item.name);

describe("search words", () => {
  it("folds umlauts, ß and their spellings", () => {
    expect(foldText("Müsli")).toBe(foldText("Musli"));
    expect(foldText("Muesli")).toBe(foldText("Müsli"));
    expect(searchWords("Coca-Cola 1,5 l")).toEqual(["coca", "cola", "1,5", "l"]);
    expect(searchWords("Milch 1.5%")).toEqual(["milch", "1,5"]);
  });

  it("finds names, not category names, word starts before compound endings", () => {
    expect(names("Milch")).toEqual(["Milch 1,5 % fettarm", "Weidemilch 3,5 % 1 l", "Milka Alpenmilch Schokolade"]);
    expect(names("Milch 1,5")).toEqual(["Milch 1,5 % fettarm"]);
    expect(names("cola")).toEqual([]);
  });

  it("tolerates umlauts and, only without exact hits, one typo", () => {
    expect(names("Musli")).toEqual(["Kölln Müsli Schoko"]);
    expect(names("Joghrt")).toEqual(["Joghurt mild"]);
    expect(searchItems(items, "Joghrt", (item) => item.name).fuzzy).toBe(true);
    expect(searchItems(items, "Joghurt", (item) => item.name).fuzzy).toBe(false);
  });

  it("suggests the category whose name matches", () => {
    const categories = [{ id: "Obst & Gemüse", label: "Obst & Gemüse" }, { id: "Milch, Molkerei & Eier", label: "Milch, Molkerei & Eier" }];
    expect(matchingCategory(categories, "milch")?.id).toBe("Milch, Molkerei & Eier");
    expect(matchingCategory(categories, "Gemuse")?.id).toBe("Obst & Gemüse");
    expect(matchingCategory(categories, "Butter")).toBeUndefined();
  });
});
