// Bilder kommen nur aus der Datenbank (Betreiberentscheidung 11.12.2026); hier nur die Herkunftsangabe
// für Open-Food-Facts-Fotos.

export type ImageCredit = { attribution: string; source_page: string; license: string; license_url: string };

// Open-Food-Facts-Fotos (CC BY-SA 3.0): Urheber und Produktseite aus der Bild-URL ableiten.
export function openFoodFactsCredit(url: string): ImageCredit | undefined {
  const match = /^https:\/\/images\.openfoodfacts\.org\/images\/products\/([\d/]+)\/[^/]+$/.exec(url);
  if (!match) return undefined;
  const gtin = match[1].replace(/\//g, "");
  return {
    attribution: "Open Food Facts contributors",
    source_page: `https://world.openfoodfacts.org/product/${gtin}`,
    license: "CC BY-SA 3.0",
    license_url: "https://creativecommons.org/licenses/by-sa/3.0/"
  };
}
