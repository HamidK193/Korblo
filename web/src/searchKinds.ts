import type { GroceryProduct } from "./data";

type SearchKind = { label: string; term: string };

const kinds = new Map<string, SearchKind>([
  ["cat_wet", { label: "Nassfutter", term: "Katzen-Nassfutter" }],
  ["cat_dry", { label: "Trockenfutter", term: "Katzen-Trockenfutter" }],
  ["cat_snack", { label: "Katzensnack", term: "Katzensnacks" }],
  ["cat_supplement", { label: "Ergänzungsfutter", term: "Katzen-Ergänzungsfutter" }],
  ["water_still", { label: "Still", term: "Stilles Wasser" }],
  ["water_medium", { label: "Medium", term: "Wasser Medium" }],
  ["water_sparkling", { label: "Sprudel", term: "Spritziges Wasser" }],
  ["water_flavoured", { label: "Mit Geschmack", term: "Wasser mit Geschmack" }],
  ["chocolate_tablet", { label: "Tafelschokolade", term: "Tafelschokolade" }],
  ["chocolate_praline", { label: "Pralinen", term: "Pralinen" }],
  ["chocolate_bar", { label: "Schokoriegel", term: "Schokoriegel" }]
]);

const broadSearchKinds = new Map([
  ["katzenfutter", "cat_"],
  ["wasser", "water_"],
  ["schokolade", "chocolate_"],
  ["schokolade & riegel", "chocolate_"]
]);

export function searchKindLabel(kind: string | null | undefined) {
  return kind ? kinds.get(kind)?.label : undefined;
}

export function searchKindSuggestions(query: string, shown: readonly Pick<GroceryProduct, "searchKind">[]) {
  const normal = query.trim().toLocaleLowerCase("de-DE").replace(/\s*&\s*/g, " & ").replace(/\s+/g, " ");
  const prefix = broadSearchKinds.get(normal);
  if (!prefix) return [];

  const suggestions = new Set<SearchKind>();
  for (const { searchKind } of shown) {
    if (!searchKind?.startsWith(prefix)) continue;
    const known = kinds.get(searchKind);
    if (known) suggestions.add(known);
    if (suggestions.size === 3) break;
  }
  return [...suggestions];
}
