import type { GroceryProduct, PriceObservation } from "./data";
import { observationTime } from "./comparison";
import { discountPercent } from "./ui";

// Reihen der Startseite (Auftrag W-D, docs/APP_ABGLEICH.md „Start: neue Reihen“).
// Auf Start stehen nur Karten mit Bild; Artikel mit Schrift-Kachel bleiben in Suche, Angeboten und Korb.
export const HOME_ROW_LIMIT = 12;
// Kandidaten je Reihe: Karten erscheinen erst mit geladenem Bild, kaputte fallen weg (imageReady.ts).
export const HOME_CANDIDATES = 24;

// Kategorie-Reihen in dieser Reihenfolge; Titel wie die Kategorie, „Alle“ öffnet sie in der Suche.
export const HOME_CATEGORY_ROWS = [
  { categoryId: "Obst & Gemüse", title: "Obst & Gemüse" },
  { categoryId: "Milch, Molkerei & Eier", title: "Molkerei" },
  { categoryId: "Fleisch, Wurst & Fisch", title: "Fleisch & Wurst" },
  { categoryId: "Getränke", title: "Getränke" }
] as const;

export type HomeItem<P extends PriceObservation = PriceObservation> = { product: GroceryProduct; price: P };

export function hasImage(product: Pick<GroceryProduct, "imageUrl">) {
  return Boolean(product.imageUrl);
}

function newestFirst<P extends PriceObservation>(left: HomeItem<P>, right: HomeItem<P>) {
  return observationTime(right.price.observedAt) - observationTime(left.price.observedAt) || left.price.price - right.price.price;
}

// „Stark reduziert“: Angebote mit Bild und bekanntem Normalpreis, nach Rabatt in % (höchster zuerst).
// shown: welche Artikel auf Start stehen dürfen (sonst nur mit Bild; im Demo-Modus alle).
export function reducedRow<P extends PriceObservation>(offers: HomeItem<P>[], shown: (product: GroceryProduct) => boolean = hasImage, limit = HOME_ROW_LIMIT) {
  return offers
    .filter((item) => shown(item.product) && discountPercent(item.price) > 0)
    .sort((left, right) => discountPercent(right.price) - discountPercent(left.price) || newestFirst(left, right))
    .slice(0, limit);
}

// Kategorie-Reihe: erst Angebote, dann übrige Preise der Kategorie, je nach Datum (neueste zuerst).
// Artikel aus den Reihen darüber (exclude) kommen nicht doppelt.
export function categoryRow<P extends PriceObservation>(
  categoryId: string,
  offers: HomeItem<P>[],
  priced: HomeItem<P>[],
  exclude: ReadonlySet<string>,
  shown: (product: GroceryProduct) => boolean = hasImage,
  limit = HOME_ROW_LIMIT
) {
  const pick = (items: HomeItem<P>[]) => items
    .filter((item) => item.product.category === categoryId && shown(item.product) && !exclude.has(item.product.id))
    .sort(newestFirst);
  const seen = new Set<string>();
  return [...pick(offers), ...pick(priced)]
    .filter((item) => !seen.has(item.product.id) && Boolean(seen.add(item.product.id)))
    .slice(0, limit);
}
