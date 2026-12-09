import type { GroceryProduct, PriceObservation } from "./data";

// Gemeinsame Regeln für Umkreis und Filter bei „Preise vergleichen“ – gleich in der iPhone-App
// (LocationPreference.swift, CatalogFilters.swift) und der Android-App (mobile/src/lib/search-filters.ts).
// Beschreibung: docs/SUCHE.md, Abschnitt „Filter, Sortierung und Umkreis“.

// Umkreis-Stufen in km, Standard 5 km.
export const RADIUS_OPTIONS = [2, 5, 10, 15, 25];
export const DEFAULT_RADIUS_KM = 5;

// Gespeicherte Werte außerhalb der Stufen (früher z. B. 30 km) auf die nächste Stufe, bei Gleichstand die kleinere;
// Unlesbares auf den Standard.
export function nearestRadius(value: unknown): number {
  const km = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(km) || km <= 0) return DEFAULT_RADIUS_KM;
  return RADIUS_OPTIONS.reduce((best, option) => Math.abs(option - km) < Math.abs(best - km) ? option : best);
}

const isLetter = (character: string) => character.toLowerCase() !== character.toUpperCase();

// „Bio“ als ganzes Wort (Wort = Folge von Buchstaben): „Bio-Milch“, „REWE Bio Joghurt“ ja; „Biotin“, „Biomilch“ nein.
export function hasBioWord(text: string): boolean {
  let word = "";
  for (const character of `${text} `) {
    if (isLetter(character)) {
      word += character;
      continue;
    }
    if (word.toLowerCase() === "bio") return true;
    word = "";
  }
  return false;
}

// Filter „Bio“: Bio-Siegel aus den Produktdaten, wo vorhanden (die Website kennt keine Siegel),
// sonst das Wort „Bio“ in Name oder Marke.
export function isBioProduct(product: Pick<GroceryProduct, "name" | "brand">): boolean {
  return hasBioWord(`${product.name} ${product.brand ?? ""}`);
}

// Filter „Nur Angebote“: von der Quelle als Aktion oder App-Preis markiert oder mit Streichpreis.
export function isOfferPrice(price: Pick<PriceObservation, "offerType" | "price" | "regularPrice">): boolean {
  return (Boolean(price.offerType) && price.offerType !== "regular") || (price.regularPrice ?? 0) > price.price;
}
