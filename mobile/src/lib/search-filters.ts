import type { PriceObservation, Product } from '@/data/products';

// Gemeinsame Regeln für Umkreis, Filter und Sortierung der Suche – gleich im Web (web/src/searchFilters.ts,
// web/src/productSort.ts) und in der iPhone-App (LocationPreference.swift, CatalogFilters.swift).
// Beschreibung: docs/SUCHE.md, Abschnitt „Filter, Sortierung und Umkreis“.

// Umkreis-Stufen in km, Standard 5 km.
export const RADIUS_OPTIONS = [2, 5, 10, 15, 25];
export const DEFAULT_RADIUS_KM = 5;

// Gespeicherte Werte außerhalb der Stufen auf die nächste Stufe, bei Gleichstand die kleinere; Unlesbares auf den Standard.
export function nearestRadius(value: unknown): number {
  const km = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(km) || km <= 0) return DEFAULT_RADIUS_KM;
  return RADIUS_OPTIONS.reduce((best, option) => (Math.abs(option - km) < Math.abs(best - km) ? option : best));
}

const isLetter = (character: string) => character.toLowerCase() !== character.toUpperCase();

// „Bio“ als ganzes Wort (Wort = Folge von Buchstaben): „Bio-Milch“, „REWE Bio Joghurt“ ja; „Biotin“, „Biomilch“ nein.
export function hasBioWord(text: string): boolean {
  let word = '';
  for (const character of `${text} `) {
    if (isLetter(character)) {
      word += character;
      continue;
    }
    if (word.toLowerCase() === 'bio') return true;
    word = '';
  }
  return false;
}

// Filter „Bio“: Bio-Siegel aus den Produktdaten (Open Food Facts), sonst das Wort „Bio“ in Name oder Marke.
export function isBioProduct(product: Pick<Product, 'name' | 'brand' | 'info'>): boolean {
  return Boolean(product.info?.labels.includes('Bio')) || hasBioWord(`${product.name} ${product.brand ?? ''}`);
}

// Filter „Nur Angebote“: von der Quelle als Aktion oder App-Preis markiert oder mit Streichpreis.
export function isOfferPrice(price: Pick<PriceObservation, 'isOffer' | 'price' | 'regularPrice'>): boolean {
  return price.isOffer === true || (price.regularPrice ?? 0) > price.price;
}

export type SearchSort = 'empfohlen' | 'preis' | 'grundpreis' | 'rabatt' | 'neueste';

export const SEARCH_SORTS: { key: SearchSort; label: string; hint: string }[] = [
  { key: 'empfohlen', label: 'Empfohlen', hint: 'Passende Treffer zuerst' },
  { key: 'preis', label: 'Preis', hint: 'Günstigster Packungspreis zuerst' },
  { key: 'grundpreis', label: 'Grundpreis', hint: 'Preis pro kg, l oder Stück, nur innerhalb derselben Einheit' },
  { key: 'rabatt', label: 'Rabatt', hint: 'Größte Ersparnis zuerst' },
  { key: 'neueste', label: 'Neueste', hint: 'Zuletzt beobachtete Preise zuerst' },
];

type Shown = Pick<PriceObservation, 'price' | 'regularPrice' | 'observedAt'>;
type Sortable = Pick<Product, 'id' | 'unit' | 'unitAmount'>;

// Vergleich für die Artikel mit Preis (gezeigter Preis je Artikel); 0 = Reihenfolge der Suche bleibt.
// Grundpreis: je Einheit eine Gruppe, die größte zuerst – kg, l und Stück werden nie miteinander verglichen.
export function searchComparator<T extends Sortable>(items: readonly T[], sort: SearchSort, priceOf: (item: T) => Shown | undefined): (a: T, b: T) => number {
  if (sort === 'empfohlen') return () => 0;
  const unitPrice = (item: T, price: Shown) => (item.unitAmount > 0 ? price.price / item.unitAmount : undefined);
  const groups = new Map<string, number>();
  if (sort === 'grundpreis') {
    for (const item of items) {
      const price = priceOf(item);
      if (price && unitPrice(item, price) !== undefined) groups.set(item.unit, (groups.get(item.unit) ?? 0) + 1);
    }
  }
  const order = [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([unit]) => unit);
  const keys = (item: T): number[] => {
    const price = priceOf(item);
    if (!price) return [1];
    if (sort === 'preis') return [0, price.price];
    if (sort === 'rabatt') return [0, -(price.regularPrice && price.regularPrice > price.price ? 1 - price.price / price.regularPrice : 0)];
    if (sort === 'neueste') return [0, -Date.parse(price.observedAt.slice(0, 10))];
    const value = unitPrice(item, price);
    return value === undefined ? [0, order.length] : [0, order.indexOf(item.unit), value];
  };
  return (a, b) => {
    const left = keys(a);
    const right = keys(b);
    for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
      const difference = (left[index] ?? 0) - (right[index] ?? 0);
      if (difference) return difference;
    }
    return 0;
  };
}
