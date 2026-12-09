import type { PriceObservation, Product } from '@/data/products';
import type { Branch, StoreId } from '@/data/stores';
import { daysBetween, germanDay } from '@/lib/observed-date';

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

// Filter „Eigenmarke“: nur Artikel mit Markenart private_label (Spalte brand_type der Preise bzw. Artikel).
// Demo-Daten und Basics haben keine Markenart und fallen damit weg.
export function isPrivateLabel(product: Pick<Product, 'brandType'>): boolean {
  return product.brandType === 'private_label';
}

// Filter „Höchstens 14 Tage alt“: der Kalendertag der Beobachtung (deutsche Zeit) liegt höchstens 14 Tage vor
// heute (`today` als „JJJJ-MM-TT“, siehe todayInGermany). Unlesbare Daten zählen nicht.
export const MAX_AGE_DAYS = 14;

export function todayInGermany(now: Date = new Date()): string {
  return germanDay(now) ?? now.toISOString().slice(0, 10);
}

export function isRecentObservation(observedAt: string, today: string, maxDays = MAX_AGE_DAYS): boolean {
  const day = germanDay(observedAt);
  return day !== undefined && daysBetween(day, today) <= maxDays;
}

// Artikel nur mit den Beobachtungen der letzten 14 Tage, bevor der gezeigte Preis bestimmt wird. Bleibt alles,
// kommt derselbe Artikel zurück (scopedToNearby merkt sich Ergebnisse je Artikel).
const recent = new WeakMap<Product, { today: string; product: Product }>();
export function withRecentPrices(product: Product, today: string): Product {
  const cached = recent.get(product);
  if (cached?.today === today) return cached.product;
  const prices = product.prices.filter((price) => isRecentObservation(price.observedAt, today));
  const result = prices.length === product.prices.length ? product : { ...product, prices };
  recent.set(product, { today, product: result });
  return result;
}

// Filter „Nur Angebote“: von der Quelle als Aktion oder App-Preis markiert oder mit Streichpreis.
export function isOfferPrice(price: Pick<PriceObservation, 'isOffer' | 'price' | 'regularPrice'>): boolean {
  return price.isOffer === true || (price.regularPrice ?? 0) > price.price;
}

export type SearchSort = 'empfohlen' | 'preis' | 'grundpreis' | 'rabatt' | 'neueste' | 'entfernung';

export const SEARCH_SORTS: { key: SearchSort; label: string; hint: string }[] = [
  { key: 'empfohlen', label: 'Empfohlen', hint: 'Passende Treffer zuerst' },
  { key: 'preis', label: 'Preis', hint: 'Günstigster Packungspreis zuerst' },
  { key: 'grundpreis', label: 'Grundpreis', hint: 'Preis pro kg, l oder Stück, nur innerhalb derselben Einheit' },
  { key: 'rabatt', label: 'Rabatt', hint: 'Größte Ersparnis zuerst' },
  { key: 'neueste', label: 'Neueste', hint: 'Zuletzt beobachtete Preise zuerst' },
  { key: 'entfernung', label: 'Entfernung', hint: 'Nächste Filiale mit dem gezeigten Preis zuerst' },
];

// „Entfernung“ nur mit Standort und geladenen Filialen; sonst gilt „Empfohlen“.
export function searchSorts(distanceAvailable: boolean): typeof SEARCH_SORTS {
  return distanceAvailable ? SEARCH_SORTS : SEARCH_SORTS.filter((option) => option.key !== 'entfernung');
}

export function effectiveSort(sort: SearchSort, distanceAvailable: boolean): SearchSort {
  return sort === 'entfernung' && !distanceAvailable ? 'empfohlen' : sort;
}

// Filter und Sortierung der Suche (Sheet „Filter & Sortierung“ und Chip „Nur Basics“).
export type SearchFilters = {
  sort: SearchSort;
  onlyDeals: boolean;
  onlyBio: boolean;
  // Nur Produkttypen (Basics): alle Marken zusammen, günstigster Preis je Menge und Kette.
  onlyBasics: boolean;
  // „Eigenmarke“: nur Markenart private_label.
  onlyPrivateLabel: boolean;
  // „Höchstens 14 Tage alt“: ältere Beobachtungen fallen weg, bevor der gezeigte Preis bestimmt wird.
  onlyRecent: boolean;
  // undefined = alle aktiven Maerkte
  storeIds: StoreId[] | undefined;
};

export const DEFAULT_SEARCH_FILTERS: SearchFilters = {
  sort: 'empfohlen', onlyDeals: false, onlyBio: false, onlyBasics: false, onlyPrivateLabel: false, onlyRecent: false, storeIds: undefined,
};

export type DistanceBranch = Pick<Branch, 'chainId' | 'member' | 'distanceKm'>;

// Entfernung eines Preises (docs/SUCHE.md, „Entfernung eines Artikels“): die nächste Filiale derselben Kette;
// bei Netto mit bekanntem Händler nur Filialen dieses Händlers, bei „Netto“ ohne Zusatz jede Netto-Filiale
// (wie „Umkreis je Händler“, docs/KETTEN.md). undefined ohne passende Filiale.
export function branchDistanceKm(price: Pick<PriceObservation, 'storeId' | 'member'>, branches: readonly DistanceBranch[]): number | undefined {
  let nearest: number | undefined;
  for (const branch of branches) {
    if (branch.chainId !== price.storeId || (price.member && branch.member !== price.member)) continue;
    if (nearest === undefined || branch.distanceKm < nearest) nearest = branch.distanceKm;
  }
  return nearest;
}

type Shown = Pick<PriceObservation, 'price' | 'regularPrice' | 'observedAt'> & Partial<Pick<PriceObservation, 'storeId' | 'member'>>;
type Sortable = Pick<Product, 'id' | 'unit' | 'unitAmount'>;

// Vergleich für die Artikel mit Preis (gezeigter Preis je Artikel); 0 = Reihenfolge der Suche bleibt.
// Grundpreis: je Einheit eine Gruppe, die größte zuerst – kg, l und Stück werden nie miteinander verglichen.
// Entfernung: nächste passende Filiale des gezeigten Preises, gleich weit = günstiger zuerst; ohne passende
// Filiale dahinter. Ohne Filialen (kein Standort) wie „Empfohlen“.
export function searchComparator<T extends Sortable>(
  items: readonly T[],
  sort: SearchSort,
  priceOf: (item: T) => Shown | undefined,
  branches: readonly DistanceBranch[] = [],
): (a: T, b: T) => number {
  if (sort === 'empfohlen' || (sort === 'entfernung' && !branches.length)) return () => 0;
  const unitPrice = (item: T, price: Shown) => (item.unitAmount > 0 ? price.price / item.unitAmount : undefined);
  const groups = new Map<string, number>();
  if (sort === 'grundpreis') {
    for (const item of items) {
      const price = priceOf(item);
      if (price && unitPrice(item, price) !== undefined) groups.set(item.unit, (groups.get(item.unit) ?? 0) + 1);
    }
  }
  const order = [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([unit]) => unit);
  const computeKeys = (item: T): number[] => {
    const price = priceOf(item);
    if (!price) return [1];
    if (sort === 'preis') return [0, price.price];
    if (sort === 'rabatt') return [0, -(price.regularPrice && price.regularPrice > price.price ? 1 - price.price / price.regularPrice : 0)];
    if (sort === 'neueste') return [0, -Date.parse(price.observedAt.slice(0, 10))];
    if (sort === 'entfernung') {
      const distance = price.storeId ? branchDistanceKm({ storeId: price.storeId, member: price.member }, branches) : undefined;
      return distance === undefined ? [0, 1] : [0, 0, distance, Math.round(price.price * 100)];
    }
    const value = unitPrice(item, price);
    return value === undefined ? [0, order.length] : [0, order.indexOf(item.unit), value];
  };
  // Schlüssel je Artikel nur einmal berechnen (gezeigter Preis, Entfernung), nicht bei jedem Vergleich.
  const cache = new Map<T, number[]>();
  const keys = (item: T): number[] => {
    let value = cache.get(item);
    if (!value) {
      value = computeKeys(item);
      cache.set(item, value);
    }
    return value;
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
