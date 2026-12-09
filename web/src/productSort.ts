import type { GroceryProduct, PriceObservation } from "./data";
import { STALE_AFTER_DAYS, formatPackageSize } from "./format";

// Sortierung der Artikel bei „Preise vergleichen“, gleiche Namen und Regeln wie in den Apps
// (docs/SUCHE.md, „Filter, Sortierung und Umkreis“). In jeder Sortierung stehen Artikel ohne Preis
// hinten; bei Gleichstand bleibt die bisherige Reihenfolge (stabil). Maßgeblich ist der gezeigte Preis.
// - Empfohlen: Suchrelevanz, dann frische Preise (bis 30 Tage) vor älteren.
// - Preis: günstigster Packungspreis zuerst.
// - Grundpreis: nur Gleiches vergleichen – je Einheit (€/kg, €/l, €/Stück) eine Gruppe, die größte zuerst;
//   Artikel ohne Grundpreis nach allen Gruppen.
// - Rabatt: größter Abstand zum Streichpreis zuerst, Preise ohne Rabatt danach.
// - Neueste: zuletzt beobachtete Preise zuerst.
// - Entfernung: nächste passende Filiale des gezeigten Preises zuerst, gleich weit der günstigere Preis, sonst wie
//   „Empfohlen“; Artikel ohne passende Filiale danach. Nur mit Standort und geladenen Filialen.
export type SortMode = "recommended" | "price" | "unit_price" | "discount" | "newest" | "distance";

export const SORT_OPTIONS: Array<{ id: SortMode; label: string }> = [
  { id: "recommended", label: "Empfohlen" },
  { id: "price", label: "Preis" },
  { id: "unit_price", label: "Grundpreis" },
  { id: "discount", label: "Rabatt" },
  { id: "newest", label: "Neueste" },
  { id: "distance", label: "Entfernung" }
];

export function isSortMode(value: unknown): value is SortMode {
  return SORT_OPTIONS.some((option) => option.id === value);
}

// „Entfernung“ nur mit Standort und geladenen Filialen anbieten.
export function sortOptions(distanceAvailable: boolean) {
  return distanceAvailable ? SORT_OPTIONS : SORT_OPTIONS.filter((option) => option.id !== "distance");
}

// Fällt der Standort weg, gilt wieder „Empfohlen“.
export function effectiveSortMode(mode: SortMode, distanceAvailable: boolean): SortMode {
  return mode === "distance" && !distanceAvailable ? "recommended" : mode;
}

type Priced = Pick<PriceObservation, "price" | "unitPrice" | "unit" | "observedAt" | "regularPrice">;
type PriceOf = (product: GroceryProduct) => Priced | undefined;

const DAY_MS = 24 * 60 * 60 * 1_000;
const UNIT_NAMES: Record<string, string> = { kg: "kg", g: "kg", l: "l", ml: "l", "stück": "Stück" };
const OBSERVED_UNITS: Record<string, string> = { kg: "kg", l: "l", "stück": "Stück", stk: "Stück", each: "Stück" };

function observedTime(price: Priced) {
  const time = Date.parse(price.observedAt);
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

// Rabatt in Prozent gegenüber dem Streichpreis, 0 ohne (oder mit unplausiblem) Streichpreis.
function discountOf(price: Priced) {
  return price.regularPrice && price.regularPrice > price.price ? 1 - price.price / price.regularPrice : 0;
}

export function isFresh(price: Priced, now = new Date()) {
  return now.getTime() - observedTime(price) <= STALE_AFTER_DAYS * DAY_MS;
}

// Grundpreis in €/kg, €/l oder €/Stück: der beobachtete, sonst aus Preis und Packung gerechnet
// (z. B. Basics „Butter · 250 g“ zum Vergleichspreis je 250 g).
export function unitPriceOf(product: Pick<GroceryProduct, "packageSize">, price: Priced): { value: number; unit: string } | undefined {
  // Beobachtete Grundpreise gibt es je kg, l oder Stück; andere Angaben rechnen wir lieber selbst.
  const observedUnit = price.unit ? OBSERVED_UNITS[price.unit.toLowerCase()] : undefined;
  if (price.unitPrice && price.unitPrice > 0 && observedUnit) return { value: price.unitPrice, unit: observedUnit };
  const size = /^(?:(\d+)\s×\s)?(\d+(?:,\d+)?)\s(kg|g|ml|l|Stück)$/.exec(formatPackageSize(product.packageSize).replace(/ /g, " "));
  if (!size || !(price.price > 0)) return undefined;
  const amount = Number(size[2].replace(",", ".")) * Number(size[1] ?? 1);
  const unit = UNIT_NAMES[size[3].toLowerCase()];
  const perUnit = size[3] === "g" || size[3] === "ml" ? amount / 1_000 : amount;
  return perUnit > 0 ? { value: price.price / perUnit, unit } : undefined;
}

// Einheiten mit Grundpreis, die häufigste zuerst (Reihenfolge der Gruppen bei „Grundpreis“).
export function unitGroups(products: GroceryProduct[], priceOf: PriceOf): string[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const price = priceOf(product);
    const unit = price ? unitPriceOf(product, price)?.unit : undefined;
    if (unit) counts.set(unit, (counts.get(unit) ?? 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "de")).map(([unit]) => unit);
}

// distanceOf: Entfernung in km zur nächsten passenden Filiale des gezeigten Preises (undefined ohne Filiale);
// fehlt sie ganz, sortiert „Entfernung“ wie „Empfohlen“.
export function sortProducts(
  products: GroceryProduct[],
  mode: SortMode,
  priceOf: PriceOf,
  { rank, now = new Date(), distanceOf }: {
    rank?: (product: GroceryProduct) => number;
    now?: Date;
    distanceOf?: (product: GroceryProduct) => number | undefined;
  } = {}
): GroceryProduct[] {
  const groups = mode === "unit_price" ? unitGroups(products, priceOf) : [];
  const keys = (product: GroceryProduct): number[] => {
    const price = priceOf(product);
    if (!price) return [1];
    if (mode === "price") return [0, price.price];
    if (mode === "newest") return [0, -observedTime(price)];
    if (mode === "discount") return [0, -discountOf(price)];
    if (mode === "unit_price") {
      const unitPrice = unitPriceOf(product, price);
      return unitPrice ? [0, groups.indexOf(unitPrice.unit), unitPrice.value] : [0, groups.length];
    }
    const recommended = [rank?.(product) ?? 0, isFresh(price, now) ? 0 : 1];
    if (mode === "distance") {
      const km = distanceOf?.(product);
      return km === undefined || !Number.isFinite(km) ? [0, 1, ...recommended] : [0, 0, km, price.price, ...recommended];
    }
    return [0, ...recommended];
  };
  return products
    .map((product, index) => ({ product, index, key: keys(product) }))
    .sort((left, right) => compareKeys(left.key, right.key) || left.index - right.index)
    .map((entry) => entry.product);
}

function compareKeys(left: number[], right: number[]) {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}
