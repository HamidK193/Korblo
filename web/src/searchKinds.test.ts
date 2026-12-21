import { describe, expect, it } from "vitest";
import { searchKindSuggestions } from "./searchKinds";
import { translator } from "./locales/messages";

const hits = (...kinds: Array<string | null | undefined>) => kinds.map((searchKind) => ({ searchKind }));

describe("Suchvorschläge aus den sichtbaren Katalogtreffern", () => {
  it.each(["Schokolade", " SCHOKOLADE  &Riegel "])("zeigt die belegten Arten für %s in Trefferreihenfolge", (query) => {
    expect(searchKindSuggestions(query, hits("chocolate_praline", "chocolate_praline", null, "chocolate_bar"))).toEqual([
      { label: "Pralinen", term: "Pralinen" },
      { label: "Schokoriegel", term: "Schokoriegel" }
    ]);
  });

  it("zeigt höchstens drei verschiedene Arten derselben breiten Suche", () => {
    expect(searchKindSuggestions("Wasser", hits("water_still", "cat_wet", "water_still", "water_sparkling", "water_medium", "water_flavoured"))).toEqual([
      { label: "Still", term: "Stilles Wasser" },
      { label: "Sprudel", term: "Spritziges Wasser" },
      { label: "Medium", term: "Wasser Medium" }
    ]);
  });

  it("verwendet für Katzenfutter präzise Anfragen", () => {
    expect(searchKindSuggestions("Katzenfutter", hits("cat_supplement", "unbekannt", "cat_wet"))).toEqual([
      { label: "Ergänzungsfutter", term: "Katzen-Ergänzungsfutter" },
      { label: "Nassfutter", term: "Katzen-Nassfutter" }
    ]);
  });

  it.each(["Milka", "Pralinen", "Schokolade Milka", "Stilles Wasser", "Katzen-Nassfutter", "3057640186158", ""])(
    "zeigt bei %s keine Vorschläge",
    (query) => expect(searchKindSuggestions(query, hits("chocolate_praline", "water_still", "cat_wet"))).toEqual([])
  );

  it("zeigt ohne belegte Art keine Vorschläge", () => {
    expect(searchKindSuggestions("Schokolade", hits(null, "unbekannt", "water_medium"))).toEqual([]);
    expect(searchKindSuggestions("Katzenfutter", [])).toEqual([]);
  });

  it.each(["Chocolate", "ÇİKOLATA", "cikolata"])("zeigt für %s übersetzte Labels mit demselben Katalogziel", (query) => {
    expect(searchKindSuggestions(query, hits("chocolate_bar"), translator("tr"))).toEqual([
      { label: "Çikolata barları", term: "Schokoriegel" }
    ]);
  });

  it.each(["Cat food", "KEDİ MAMASI", "kedi maması"])("erkennt %s unabhängig von der Oberflächensprache", (query) => {
    expect(searchKindSuggestions(query, hits("cat_wet"), translator("en"))).toEqual([
      { label: "Wet food", term: "Katzen-Nassfutter" }
    ]);
  });
});
