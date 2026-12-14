import { NBSP } from "./format";
import { supabase } from "./supabase";

// PostgREST liefert numeric je nach Einstellung als Zahl oder Text.
type NumericValue = number | string | null | undefined;

type BasicSummaryRow = {
  basic_type: string;
  basic_name: string;
  position?: number | null;
  reference_amount: NumericValue;
  reference_unit: string;
  offer_count: NumericValue;
  retailer_count: NumericValue;
  min_comparable_price: NumericValue;
  newest_observed_at: string | null;
};

type BasicPriceRow = {
  basic_type: string;
  basic_name: string;
  reference_amount: NumericValue;
  reference_unit: string;
  comparable_price: NumericValue;
  observation_id?: string | null;
  product_name: string | null;
  brand_name?: string | null;
  retailer_name: string | null;
  // Kette aus der Datenbank (Migration 20261214120000): „Netto Marken-Discount“ und „Netto Dansk“ → „Netto“.
  chain_name?: string | null;
  price: NumericValue;
  package?: { original?: string | null } | null;
  observed_at: string | null;
  valid_until?: string | null;
  offer_type?: "regular" | "sale" | "app_discount" | null;
  // Erst ab der Migration 20261208120000 vorhanden.
  regular_price?: NumericValue;
  requires_app?: boolean | null;
  app_name?: string | null;
};

export type BasicSummary = {
  id: string;
  name: string;
  referenceAmount: number;
  referenceUnit: string;
  offerCount: number;
  retailerCount: number;
  minComparablePrice: number;
  newestObservedAt: string | null;
};

export type BasicOffer = {
  id: string;
  basicType: string;
  productName: string;
  brandName: string | null;
  retailerName: string;
  price: number;
  comparablePrice: number;
  referenceAmount: number;
  referenceUnit: string;
  packageLabel: string | null;
  observedAt: string;
  validUntil: string | null;
  regularPrice: number | null;
  requiresApp: boolean;
  appName: string | null;
};

const amountFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });

// Fehler und eine fehlende Ansicht (Migration nicht eingespielt) ergeben still eine leere Liste.
export async function loadBasicSummaries(signal: AbortSignal): Promise<BasicSummary[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from("public_basic_summary")
      .select("*")
      .order("position")
      .abortSignal(signal);
    if (error) return [];
    return ((data ?? []) as unknown as BasicSummaryRow[]).map(mapSummary).filter(isPresent);
  } catch {
    return [];
  }
}

export async function loadBasicOffers(basicType: string, signal: AbortSignal): Promise<BasicOffer[]> {
  if (!supabase || !basicType) return [];
  try {
    const { data, error } = await supabase.from("public_basic_prices")
      .select("*")
      .eq("basic_type", basicType)
      .order("comparable_price")
      .abortSignal(signal);
    if (error) return [];
    return ((data ?? []) as unknown as BasicPriceRow[]).map(mapOffer).filter(isPresent);
  } catch {
    return [];
  }
}

// Alle Basics-Angebote auf einmal (wenige hundert Zeilen), je Typ gruppiert; null bei Fehler.
export async function loadAllBasicOffers(basicTypes: string[], signal: AbortSignal): Promise<Record<string, BasicOffer[]> | null> {
  if (!supabase || !basicTypes.length) return null;
  try {
    const { data, error } = await supabase.from("public_basic_prices")
      .select("*")
      .in("basic_type", basicTypes)
      .order("comparable_price")
      .limit(5000)
      .abortSignal(signal);
    if (error) return null;
    const grouped: Record<string, BasicOffer[]> = Object.fromEntries(basicTypes.map((type) => [type, []]));
    ((data ?? []) as unknown as BasicPriceRow[]).map(mapOffer).filter(isPresent)
      .forEach((offer) => grouped[offer.basicType]?.push(offer));
    return grouped;
  } catch {
    return null;
  }
}

// Günstigstes Angebot je Kette, sortiert nach Vergleichspreis. App-Preise nur, wenn gewünscht.
export function cheapestOfferPerRetailer(
  offers: BasicOffer[],
  { includeAppOffers = true }: { includeAppOffers?: boolean } = {}
): BasicOffer[] {
  const best = new Map<string, BasicOffer>();
  for (const offer of offers) {
    if (offer.requiresApp && !includeAppOffers) continue;
    const key = retailerKey(offer.retailerName);
    const current = best.get(key);
    if (!current || compareOffers(offer, current) < 0) best.set(key, offer);
  }
  return [...best.values()].sort(compareOffers);
}

// 1000 g → „1 kg“, 1000 ml → „1 l“, 10 Stück bleibt „10 Stück“ (geschütztes Leerzeichen).
export function formatReferenceAmount(amount: number, unit: string) {
  const trimmed = unit.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "g" && amount >= 1000) return `${amountFormat.format(amount / 1000)}${NBSP}kg`;
  if (lower === "ml" && amount >= 1000) return `${amountFormat.format(amount / 1000)}${NBSP}l`;
  if (lower === "each" || lower === "stk") return `${amountFormat.format(amount)}${NBSP}Stück`;
  return `${amountFormat.format(amount)}${NBSP}${trimmed}`;
}

function mapSummary(row: BasicSummaryRow): BasicSummary | null {
  const referenceAmount = toNumber(row.reference_amount);
  const minComparablePrice = toNumber(row.min_comparable_price);
  if (!row.basic_type || !row.basic_name || !referenceAmount || referenceAmount <= 0 || minComparablePrice === null) {
    return null;
  }
  return {
    id: row.basic_type,
    name: row.basic_name,
    referenceAmount,
    referenceUnit: row.reference_unit,
    offerCount: toNumber(row.offer_count) ?? 0,
    retailerCount: toNumber(row.retailer_count) ?? 0,
    minComparablePrice,
    newestObservedAt: row.newest_observed_at
  };
}

function mapOffer(row: BasicPriceRow, index: number): BasicOffer | null {
  const price = toNumber(row.price);
  const comparablePrice = toNumber(row.comparable_price);
  const referenceAmount = toNumber(row.reference_amount);
  // Kettenname aus chain_name, sonst wie bisher der Händlername (Rückfall). Danach gruppiert
  // cheapestOfferPerRetailer: je Kette ein Eintrag.
  const retailerName = row.chain_name?.trim() || row.retailer_name?.trim();
  if (price === null || comparablePrice === null || !referenceAmount || !retailerName || !row.observed_at) return null;

  const regularPrice = toNumber(row.regular_price);
  return {
    id: row.observation_id ?? `${row.basic_type}:${retailerName}:${index}`,
    basicType: row.basic_type,
    productName: row.product_name?.trim() || row.basic_name,
    brandName: row.brand_name?.trim() || null,
    retailerName,
    price,
    comparablePrice,
    referenceAmount,
    referenceUnit: row.reference_unit,
    packageLabel: row.package?.original?.trim() || null,
    observedAt: row.observed_at,
    validUntil: row.valid_until ?? null,
    // Ein „Normalpreis“ unter oder gleich dem Preis wäre irreführend und wird nicht gezeigt.
    regularPrice: regularPrice !== null && regularPrice > price ? regularPrice : null,
    requiresApp: row.requires_app ?? row.offer_type === "app_discount",
    appName: row.app_name?.trim() || null
  };
}

function compareOffers(left: BasicOffer, right: BasicOffer) {
  return left.comparablePrice - right.comparablePrice
    || Number(left.requiresApp) - Number(right.requiresApp)
    || observationTime(right.observedAt) - observationTime(left.observedAt)
    || left.price - right.price
    || left.retailerName.localeCompare(right.retailerName, "de");
}

function retailerKey(name: string) {
  return name.trim().toLocaleLowerCase("de-DE").replace(/\s+/g, " ");
}

function observationTime(value: string) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function toNumber(value: NumericValue): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isPresent<T>(value: T | null): value is T {
  return value !== null;
}
