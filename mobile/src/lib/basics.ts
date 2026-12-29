import { BASIC_CATEGORIES } from '@/data/basic-categories';
import { formatEuro } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';
import { matchesSearch, searchWords } from '@/lib/search-words';

// „Basics“: Produkttypen wie „Butter · 250 g“, die vergleichbare Artikel verschiedener
// Marken und Ketten zusammenfassen. Die Views haben keinen Ortsfilter (ganz Deutschland).

// PostgREST liefert numeric je nach Einstellung als Zahl oder Text.
type Numeric = number | string | null | undefined;

export type BasicSummaryRow = {
  basic_type: string;
  basic_name: string;
  position: number | null;
  reference_amount: Numeric;
  reference_unit: string;
  offer_count: Numeric;
  retailer_count: Numeric;
  min_comparable_price: Numeric;
  newest_observed_at: string | null;
};

export type BasicPriceRow = {
  basic_type: string;
  basic_name: string;
  reference_amount: Numeric;
  reference_unit: string;
  comparable_price: Numeric;
  observation_id?: string | null;
  article_id?: string | null;
  product_name: string | null;
  brand_name: string | null;
  retailer_name: string | null;
  retailer_id?: string | null;
  // Erst ab der Migration 20261214120000: Name der Kette („Netto“ für Netto Marken-Discount und Netto Dansk).
  chain_name?: string | null;
  price: Numeric;
  unit_price?: Numeric;
  unit?: string | null;
  package: { original?: string | null; total?: Numeric; unit?: string | null } | null;
  observed_at: string | null;
  valid_until: string | null;
  offer_type: 'regular' | 'sale' | 'app_discount' | string | null;
  // Erst ab der Migration 20261208120000 vorhanden.
  regular_price?: Numeric;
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
  newestObservedAt?: string;
};

export type BasicTypeMetadata = Pick<BasicOffer, 'basicType' | 'basicName' | 'referenceAmount' | 'referenceUnit'>;

type ProductTypeRow = { id: string; name: string; reference_amount: Numeric; reference_unit: string };

export type BasicOffer = {
  id: string;
  basicType: string;
  basicName: string;
  // Artikel-ID wie in der Einkaufsliste (falls die View sie liefert).
  articleId?: string;
  productName: string;
  brandName?: string;
  retailerName: string;
  // Kette aus chain_name (Datenseite, 14.12.2026): ein Name je Kette, auch für Ketten mit mehreren Händlern.
  // Fehlt er, gilt retailerName (basicMarket in lib/basket-prices.ts).
  chainName?: string;
  // retailers.id (z. B. netto_md): der Händler bei Ketten mit mehreren Händlern.
  retailerId?: string;
  price: number;
  comparablePrice: number;
  referenceAmount: number;
  referenceUnit: string;
  packageLabel?: string;
  // Packungsmenge in packageUnit (z. B. 500 und „g“), für die Umrechnung auf andere Größen.
  packageAmount?: number;
  packageUnit?: string;
  // Kalendertage als YYYY-MM-DD.
  observedAt: string;
  validUntil?: string;
  // Nur gesetzt, wenn er über dem Preis liegt (sonst irreführend).
  regularPrice?: number;
  requiresApp: boolean;
  appName?: string;
  // Aktionspreis (offer_type sale/app_discount).
  isOffer?: boolean;
};

// Gemeinsamer Zwischenspeicher im Modul: Start, Suche und Mitteilungen fragen Übersicht und Angebote
// je Schlüssel nur einmal ab und teilen sich eine laufende Abfrage. Sie hat ein eigenes Zeitlimit;
// bricht ein Aufrufer über sein Signal ab, endet nur sein Warten. Fehlschläge werden nicht gespeichert
// (der nächste Aufruf fragt neu), „Erneut laden“ leert alles (clearBasicsCache in reloadPrices).
export const BASICS_TIMEOUT_MS = 12_000;
const requests = new Map<string, Promise<unknown>>();

export function clearBasicsCache() {
  requests.clear();
}

function shared<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const running = requests.get(key) as Promise<T> | undefined;
  if (running) return running;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BASICS_TIMEOUT_MS);
  const request = load(controller.signal).finally(() => clearTimeout(timer));
  requests.set(key, request);
  request.catch(() => {
    if (requests.get(key) === request) requests.delete(key);
  });
  return request;
}

// Wartet auf die gemeinsame Abfrage, endet aber sofort, wenn `signal` abbricht (die Abfrage läuft weiter).
function waitFor<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return request;
  if (signal.aborted) return Promise.reject(new Error('abgebrochen'));
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new Error('abgebrochen'));
    signal.addEventListener('abort', abort);
    request.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

// Ohne Supabase-Konfiguration, bei Fehlern oder fehlender View (Migration nicht eingespielt): leere Liste.
export async function loadBasicSummaries(signal?: AbortSignal): Promise<BasicSummary[]> {
  if (!supabase) return [];
  try {
    return await waitFor(shared('summaries', fetchSummaries), signal);
  } catch {
    return [];
  }
}

// Typ-Metadaten für gespeicherte Korbeinträge gibt es auch ohne Preis in der Angebotsübersicht.
export async function loadBasicTypeMetadata(ids: readonly string[], signal?: AbortSignal): Promise<BasicTypeMetadata[]> {
  const client = supabase;
  const wanted = [...new Set(ids.filter(isBasicTypeId))].sort();
  if (!client || !wanted.length || signal?.aborted) return [];
  return waitFor(shared(`metadata:${wanted.join(',')}`, async (requestSignal) => {
    const { data, error } = await client.from('product_types').select('id,name,reference_amount,reference_unit')
      .in('id', wanted).abortSignal(requestSignal).returns<ProductTypeRow[]>();
    if (error || !Array.isArray(data)) throw error ?? new Error('Typ-Metadaten fehlen.');
    return data.flatMap((row) => {
      const amount = toNumber(row.reference_amount);
      if (!wanted.includes(row.id) || !row.name?.trim() || !row.reference_unit?.trim() || amount === undefined || amount <= 0) return [];
      return [{
        basicType: row.id, basicName: row.name, referenceAmount: amount, referenceUnit: row.reference_unit,
      }];
    });
  }), signal);
}

async function fetchSummaries(signal: AbortSignal): Promise<BasicSummary[]> {
  const { data, error } = await supabase!.from('public_basic_summary').select('*').order('position')
    .abortSignal(signal).returns<BasicSummaryRow[]>();
  if (error || !Array.isArray(data)) throw error ?? new Error('Keine Basics-Übersicht');
  return data.flatMap((row) => {
    const summary = mapSummary(row);
    return summary ? [summary] : [];
  });
}

// `throwOnError`: Fehler weitergeben statt leer zurückzugeben (die Liste versucht es dann erneut).
export async function loadBasicOffers(basicType: string, signal?: AbortSignal, options: { throwOnError?: boolean } = {}): Promise<BasicOffer[]> {
  if (!supabase || !basicType) return [];
  try {
    const request = supabase.from('public_basic_prices').select('*').eq('basic_type', basicType).order('comparable_price');
    if (signal) request.abortSignal(signal);
    const { data, error } = await request.returns<BasicPriceRow[]>();
    if (error) throw error;
    if (!Array.isArray(data)) return [];
    return data.flatMap((row, index) => {
      const offer = mapOffer(row, index);
      return offer ? [offer] : [];
    });
  } catch (error) {
    if (options.throwOnError) throw error;
    return [];
  }
}

// Alle Angebote der genannten Typen auf einmal (wenige hundert Zeilen), je Typ gruppiert; null bei Fehler.
// Für die Basics-Karten auf Start, damit sie dieselben Angebote zeigen wie die Produktseite.
// Gemeinsam genutzt (Schlüssel: die sortierten Typen); das Ergebnis bitte nicht verändern.
export async function loadAllBasicOffers(basicTypes: readonly string[], signal?: AbortSignal): Promise<Record<string, BasicOffer[]> | null> {
  if (!supabase || !basicTypes.length) return null;
  const types = [...new Set(basicTypes)].sort();
  try {
    return await waitFor(shared(`offers:${types.join(',')}`, (inner) => fetchAllOffers(types, inner)), signal);
  } catch {
    return null;
  }
}

async function fetchAllOffers(basicTypes: readonly string[], signal: AbortSignal): Promise<Record<string, BasicOffer[]>> {
  const { data, error } = await supabase!.from('public_basic_prices').select('*').in('basic_type', [...basicTypes])
    .order('comparable_price').limit(5000).abortSignal(signal).returns<BasicPriceRow[]>();
  if (error || !Array.isArray(data)) throw error ?? new Error('Keine Basics-Angebote');
  const grouped: Record<string, BasicOffer[]> = Object.fromEntries(basicTypes.map((type) => [type, []]));
  data.forEach((row, index) => {
    const offer = mapOffer(row, index);
    if (offer) grouped[offer.basicType]?.push(offer);
  });
  return grouped;
}

// Produkttyp-ID aus data/product_types.json (z. B. water_15l), kein einzelner Artikel.
export function isBasicTypeId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(BASIC_CATEGORIES, id);
}

// „Nur Basics“ in der Suche: Produkttypen, deren Name alle Suchwörter trifft (Regel in search-words.ts),
// optional nur einer Kategorie.
export function searchBasics<T extends Pick<BasicSummary, 'id' | 'name'>>(basics: readonly T[], query: string, category?: string): T[] {
  const terms = searchWords(query);
  return basics.filter((basic) => {
    if (category && (BASIC_CATEGORIES[basic.id] ?? 'sonstiges') !== category) return false;
    return matchesSearch(terms, searchWords(basic.name));
  });
}

const amountFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

// 500 g → „500 g“, 1000 g → „1 kg“, 1000 ml → „1 l“, 10 each → „10 Stück“.
export function formatReferenceAmount(amount: number, unit: string): string {
  const normalized = unit.trim().toLowerCase();
  if (normalized === 'g' || normalized === 'ml') {
    const large = amount >= 1000;
    const label = normalized === 'g' ? (large ? 'kg' : 'g') : large ? 'l' : 'ml';
    return `${amountFormat.format(large ? amount / 1000 : amount)} ${label}`;
  }
  if (normalized === 'each' || normalized === 'stk' || normalized === 'stück') {
    return `${amountFormat.format(amount)} Stück`;
  }
  return `${amountFormat.format(amount)} ${unit.trim()}`;
}

// „1,98 € je 500 g“, „0,99 € je 1 l“, „2,49 € je 10 Stück“.
export function formatComparablePrice(price: number, amount: number, unit: string): string {
  return `${formatEuro(price)} je ${formatReferenceAmount(amount, unit)}`;
}

export function marketCountLabel(count: number): string {
  return count === 1 ? '1 Markt' : `${count} Märkte`;
}

function mapSummary(row: BasicSummaryRow): BasicSummary | undefined {
  const referenceAmount = toNumber(row.reference_amount);
  const minComparablePrice = toNumber(row.min_comparable_price);
  if (!row.basic_type || !row.basic_name || !referenceAmount || referenceAmount <= 0 || minComparablePrice === undefined) {
    return undefined;
  }
  return {
    id: row.basic_type,
    name: row.basic_name,
    referenceAmount,
    referenceUnit: row.reference_unit,
    offerCount: toNumber(row.offer_count) ?? 0,
    retailerCount: toNumber(row.retailer_count) ?? 0,
    minComparablePrice,
    newestObservedAt: row.newest_observed_at ? calendarDay(row.newest_observed_at) : undefined,
  };
}

function mapOffer(row: BasicPriceRow, index: number): BasicOffer | undefined {
  const price = toNumber(row.price);
  const comparablePrice = toNumber(row.comparable_price);
  const referenceAmount = toNumber(row.reference_amount);
  const retailerName = row.retailer_name?.trim();
  const observedAt = row.observed_at ? calendarDay(row.observed_at) : undefined;
  if (price === undefined || comparablePrice === undefined || !referenceAmount || !retailerName || !observedAt) {
    return undefined;
  }
  const regularPrice = toNumber(row.regular_price);
  const chainName = row.chain_name?.trim();
  const retailerId = row.retailer_id?.trim();
  return {
    id: row.observation_id ?? `${row.basic_type}:${retailerName}:${index}`,
    basicType: row.basic_type,
    basicName: row.basic_name,
    articleId: row.article_id ?? undefined,
    productName: row.product_name?.trim() || row.basic_name,
    brandName: row.brand_name?.trim() || undefined,
    retailerName,
    ...(chainName ? { chainName } : {}),
    ...(retailerId ? { retailerId } : {}),
    price,
    comparablePrice,
    referenceAmount,
    referenceUnit: row.reference_unit,
    packageLabel: row.package?.original?.trim() || undefined,
    packageAmount: toNumber(row.package?.total),
    packageUnit: row.package?.unit?.trim() || undefined,
    observedAt,
    validUntil: row.valid_until ? calendarDay(row.valid_until) : undefined,
    regularPrice: regularPrice !== undefined && regularPrice > price ? regularPrice : undefined,
    requiresApp: row.requires_app ?? row.offer_type === 'app_discount',
    appName: row.app_name?.trim() || undefined,
    isOffer: row.offer_type ? row.offer_type !== 'regular' : undefined,
  };
}

// Zeitstempel als Kalendertag in der Zeitzone des Geräts; reine Daten bleiben unverändert.
export function calendarDay(value: string): string | undefined {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toNumber(value: Numeric): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
