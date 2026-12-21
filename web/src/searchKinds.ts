import type { GroceryProduct } from "./data";
import { translator, type Translate } from "./locales/messages";

const terms = {
  cat_wet: "Katzen-Nassfutter",
  cat_dry: "Katzen-Trockenfutter",
  cat_snack: "Katzensnacks",
  cat_supplement: "Katzen-Ergänzungsfutter",
  water_still: "Stilles Wasser",
  water_medium: "Wasser Medium",
  water_sparkling: "Spritziges Wasser",
  water_flavoured: "Wasser mit Geschmack",
  chocolate_tablet: "Tafelschokolade",
  chocolate_praline: "Pralinen",
  chocolate_bar: "Schokoriegel"
} as const;

type SearchKind = keyof typeof terms;

const broadSearchKinds = new Map([
  ["katzenfutter", "cat_"],
  ["cat food", "cat_"],
  ["kedi mamasi", "cat_"],
  ["wasser", "water_"],
  ["water", "water_"],
  ["su", "water_"],
  ["schokolade", "chocolate_"],
  ["schokolade & riegel", "chocolate_"],
  ["chocolate", "chocolate_"],
  ["çikolata", "chocolate_"],
  ["cikolata", "chocolate_"]
]);

function isSearchKind(kind: string): kind is SearchKind {
  return Object.hasOwn(terms, kind);
}

export function searchKindLabel(kind: string | null | undefined, t: Translate = translator("de")) {
  return kind && isSearchKind(kind) ? t(`search.kind.${kind}`) : undefined;
}

export function searchKindSuggestions(query: string, shown: readonly Pick<GroceryProduct, "searchKind">[], t: Translate = translator("de")) {
  const normal = query.normalize("NFKC").trim().toLowerCase().replace(/i\u0307|ı/g, "i").replace(/\s*&\s*/g, " & ").replace(/\s+/g, " ");
  const prefix = broadSearchKinds.get(normal);
  if (!prefix) return [];

  const suggestions = new Set<SearchKind>();
  for (const { searchKind } of shown) {
    if (searchKind?.startsWith(prefix) && isSearchKind(searchKind)) suggestions.add(searchKind);
    if (suggestions.size === 3) break;
  }
  return [...suggestions].map((kind) => ({ label: t(`search.kind.${kind}`), term: terms[kind] }));
}
