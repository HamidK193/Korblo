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

// Bio-Siegel in den Produktdaten (Open Food Facts `labels_tags`, aus public_catalog_articles).
export const ORGANIC_LABEL = "en:organic";

// Filter „Bio“: Bio-Siegel aus den Produktdaten oder das Wort „Bio“ in Name oder Marke.
export function isBioProduct(product: Pick<GroceryProduct, "name" | "brand" | "labels">): boolean {
  return Boolean(product.labels?.includes(ORGANIC_LABEL)) || hasBioWord(`${product.name} ${product.brand ?? ""}`);
}

// Filter „Eigenmarke“: nur Artikel mit Markenart `private_label`.
export function isPrivateLabel(product: Pick<GroceryProduct, "brandType">): boolean {
  return product.brandType === "private_label";
}

// Filter „Höchstens 14 Tage alt“.
export const MAX_AGE_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1_000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
let berlinDate: Intl.DateTimeFormat | null | undefined;

// Kalendertag in deutscher Zeit als fortlaufende Tageszahl; ein reines Datum („2026-11-25“) ist schon der Tag.
// Ohne Zeitzonendaten im Browser gilt UTC.
export function germanCalendarDay(value: string | Date): number | undefined {
  if (typeof value === "string") {
    const date = DATE_ONLY.exec(value.trim());
    if (date) return Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])) / DAY_MS;
  }
  const time = typeof value === "string" ? Date.parse(value) : value.getTime();
  if (!Number.isFinite(time)) return undefined;
  if (berlinDate === undefined) {
    try {
      berlinDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
    } catch {
      berlinDate = null;
    }
  }
  if (!berlinDate) return Math.floor(time / DAY_MS);
  const parts = Object.fromEntries(berlinDate.formatToParts(new Date(time)).map((part) => [part.type, part.value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / DAY_MS;
}

// „Höchstens 14 Tage alt“: der Kalendertag der Beobachtung (deutsche Zeit) liegt höchstens maxAgeDays vor heute.
// Unlesbare Daten fallen weg.
export function isWithinDays(observedAt: string, maxAgeDays: number, now = new Date()): boolean {
  const day = germanCalendarDay(observedAt);
  const today = germanCalendarDay(now);
  return day !== undefined && today !== undefined && today - day <= maxAgeDays;
}

// Nur Preise, die höchstens maxAgeDays alt sind – vor der Wahl des gezeigten (günstigsten) Preises.
export function withRecentPrices<T extends Pick<GroceryProduct, "prices">>(product: T, maxAgeDays: number, now = new Date()): T {
  const prices = product.prices.filter((price) => isWithinDays(price.observedAt, maxAgeDays, now));
  return prices.length === product.prices.length ? product : { ...product, prices };
}

// Filter „Nur Angebote“: von der Quelle als Aktion oder App-Preis markiert oder mit Streichpreis.
export function isOfferPrice(price: Pick<PriceObservation, "offerType" | "price" | "regularPrice">): boolean {
  return (Boolean(price.offerType) && price.offerType !== "regular") || (price.regularPrice ?? 0) > price.price;
}
