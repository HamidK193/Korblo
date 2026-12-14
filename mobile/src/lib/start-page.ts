import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ImageKind, PriceObservation, Product } from '@/data/products';
import { chainTable, type StoreId } from '@/data/stores';
import { basicTypeProduct } from '@/lib/basket-prices';
import { formatReferenceAmount, type BasicSummary } from '@/lib/basics';
import { catalogCategoryId, packageAmount, retryOnTimeout } from '@/lib/catalog';
import { HOME_CATEGORY_ROWS, type HomeRowItem } from '@/lib/home-rows';
import type { Coordinates } from '@/lib/locate';
import { germanDay } from '@/lib/observed-date';
import { findPlace, placeLabel, type Place } from '@/lib/place';
import { supabase } from '@/lib/supabase';

// Start in einer Abfrage: RPC public.start_page (Plan docs/START_RPC.md, live seit 14.12.2026, wie die Website).
// Die Reihen „Angebote“ bzw. „Gerade beobachtet“, Basics, „Stark reduziert“ und die vier Kategorien kommen fertig
// vom Server, nur mit Preis und Bild, kein Artikel doppelt. Scheitert die RPC, baut Start die Reihen wie bisher
// aus allen Preisen (lib/home-rows.ts). Favoriten und „Zuletzt angesehen“ bleiben auf dem Gerät.

type StartArticleRow = {
  article_id: string | null;
  product_id: string;
  name: string;
  brand_name: string | null;
  package_label: string | null;
  category: string | null;
  image_thumb_url: string | null;
  image_url: string | null;
  image_kind: string | null;
  price: number | string;
  regular_price: number | string | null;
  offer_type: string | null;
  valid_until: string | null;
  observed_at: string;
  chain_id: string | null;
};

type StartBasicRow = {
  basic_type: string;
  basic_name: string;
  reference_amount: number | string;
  reference_unit: string;
  thumb_url: string | null;
  image_url: string | null;
  image_kind?: string | null;
  comparable_price: number | string;
  converted: boolean;
  observed_at: string;
  chain_id: string | null;
  chain_count: number;
  position: number;
};

export type StartPageResponse = {
  rows?: {
    offers?: StartArticleRow[];
    observed?: StartArticleRow[];
    basics?: StartBasicRow[];
    reduced?: StartArticleRow[];
    categories?: { category: string; title: string; items?: StartArticleRow[] }[];
  };
};

// Karte der Basics-Leiste (wie BasicCardData in components/home-basics.tsx) mit dem Bild aus der Antwort.
export type StartBasicCard = {
  basic: BasicSummary;
  product: Product;
  best: PriceObservation;
  markets: number;
  imageUrl: string;
  imageKind: ImageKind;
};

export type StartPage = {
  offers: HomeRowItem[];
  observed: HomeRowItem[];
  reduced: HomeRowItem[];
  basics: StartBasicCard[];
  categories: { categoryId: string; title: string; items: HomeRowItem[] }[];
};

export type StartParams = {
  p_lat: number;
  p_lon: number;
  p_radius_km: number;
  p_chains: StoreId[] | null;
  p_include_app: boolean;
};

// App-Preise zählen auf Android wie bisher mit (es gibt keinen Schalter „App-Rabatte“, die Preisdaten enthalten sie).
export const START_INCLUDE_APP = true;
export const START_CACHE_MS = 10 * 60_000;

const round2 = (value: number) => Math.round(value * 100) / 100;

// `center` ist die Mitte der gewählten PLZ (placeCenter), nie die Position des Geräts; gerundet auf etwa 1 km.
export function startParams(center: Coordinates, radiusKm: number, chains: readonly StoreId[]): StartParams {
  return {
    p_lat: round2(center.latitude),
    p_lon: round2(center.longitude),
    p_radius_km: Math.max(1, Math.min(50, Math.round(radiusKm))),
    p_chains: chains.length ? [...chains].sort() : null,
    p_include_app: START_INCLUDE_APP,
  };
}

export const startKey = (params: StartParams) => JSON.stringify(params);

const cache = new Map<string, { at: number; page: StartPage }>();
const pending = new Map<string, Promise<StartPage>>();

// Eine Antwort gilt 10 Minuten; gleiche Anfragen, die gerade laufen, teilen sich die Antwort. Fehler 57014
// (Zeitgrenze der Datenbank) zweimal wiederholen, nach 0,8 und 1,6 s; danach wirft die Funktion.
export function loadStartPage(params: StartParams, now: () => number = Date.now): Promise<StartPage> {
  const key = startKey(params);
  const hit = cache.get(key);
  if (hit && now() - hit.at < START_CACHE_MS) return Promise.resolve(hit.page);
  const running = pending.get(key);
  if (running) return running;
  const client = supabase;
  if (!client) return Promise.reject(new Error('Supabase fehlt'));
  const request = retryOnTimeout(() => client.rpc('start_page', params))
    .then(({ data, error }) => {
      if (error) throw new Error(error.message);
      const page = mapStartPage((data ?? {}) as StartPageResponse);
      for (const [old, entry] of cache) if (now() - entry.at >= START_CACHE_MS) cache.delete(old);
      cache.set(key, { at: now(), page });
      return page;
    })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

// Nur für Tests: Zwischenspeicher leeren.
export function clearStartPageCache() {
  cache.clear();
  pending.clear();
}

const STANDARD = new Set<string>(chainTable.filter((chain) => chain.standard).map((chain) => chain.id));
const standardChain = (id: string | null | undefined) => (id && STANDARD.has(id) ? (id as StoreId) : undefined);
const https = (url: string | null | undefined) => (url?.startsWith('https://') ? url : undefined);
const day = (observedAt: string) => germanDay(observedAt) ?? observedAt.slice(0, 10);

function imageKind(kind: string | null | undefined): ImageKind {
  return kind === 'produce' || kind === 'packshot' ? kind : 'ai_packshot';
}

// Artikel als Produkt mit genau dem gezeigten Preis. Die ID ist die article_id wie bei allen Preisen der App;
// die Produktseite lädt beim Öffnen alle Preise.
function startItem(row: StartArticleRow): HomeRowItem | undefined {
  const storeId = standardChain(row.chain_id);
  const imageUrl = https(row.image_url) ?? https(row.image_thumb_url);
  const price = Number(row.price);
  if (!row.article_id || !storeId || !imageUrl || !(price > 0)) return undefined;
  const regular = row.regular_price === null ? Number.NaN : Number(row.regular_price);
  const observation: PriceObservation = {
    storeId,
    price,
    regularPrice: regular > price ? regular : undefined,
    source: 'Korblo',
    observedAt: day(row.observed_at),
    validUntil: row.valid_until ?? undefined,
    isOffer: row.offer_type ? row.offer_type !== 'regular' : regular > price,
    demo: false,
  };
  const kind = row.image_kind ? imageKind(row.image_kind) : undefined;
  const product: Product = {
    id: row.article_id,
    name: row.name,
    brand: row.brand_name ?? '',
    categoryId: catalogCategoryId(row.category),
    packageSize: row.package_label || 'Packung unbekannt',
    ...packageAmount(row.package_label),
    imageUrl,
    imageThumbUrl: https(row.image_thumb_url),
    ...(kind === 'ai_packshot' || kind === 'produce' ? { imageAi: true } : {}),
    ...(kind ? { imageKind: kind } : {}),
    prices: [observation],
    history: [],
  };
  return { product, price: observation };
}

function startBasic(row: StartBasicRow): StartBasicCard | undefined {
  const storeId = standardChain(row.chain_id);
  const imageUrl = https(row.thumb_url) ?? https(row.image_url);
  const price = Number(row.comparable_price);
  const referenceAmount = Number(row.reference_amount);
  if (!storeId || !imageUrl || !(price > 0) || !(referenceAmount > 0)) return undefined;
  const basic: BasicSummary = {
    id: row.basic_type,
    name: row.basic_name,
    referenceAmount,
    referenceUnit: row.reference_unit,
    offerCount: row.chain_count,
    retailerCount: row.chain_count,
    minComparablePrice: price,
    newestObservedAt: row.observed_at,
  };
  const best: PriceObservation = {
    storeId,
    price,
    source: 'Basics',
    observedAt: day(row.observed_at),
    demo: false,
    convertedTo: row.converted ? formatReferenceAmount(referenceAmount, row.reference_unit) : undefined,
  };
  const product = { ...basicTypeProduct({ basicType: row.basic_type, basicName: row.basic_name, referenceAmount, referenceUnit: row.reference_unit }), prices: [best] };
  return { basic, product, best, markets: Math.max(1, row.chain_count), imageUrl, imageKind: row.image_kind === 'produce' ? 'produce' : 'ai_packshot' };
}

// Antwort → Reihen. Ohne Standardkette, Bild oder Preis fällt eine Karte weg; ein Artikel steht nur in der ersten
// Reihe, in der er vorkommt (die RPC liefert keine Doppelten, das hier sichert es nur ab).
export function mapStartPage(response: StartPageResponse): StartPage {
  const rows = response.rows ?? {};
  const seen = new Set<string>();
  const items = (list: StartArticleRow[] | undefined) => (list ?? []).flatMap((row) => {
    const item = startItem(row);
    if (!item || seen.has(item.product.id)) return [];
    seen.add(item.product.id);
    return [item];
  });
  const offers = items(rows.offers);
  const observed = items(rows.observed);
  const reduced = items(rows.reduced);
  const categories = (rows.categories ?? []).map((row) => {
    const categoryId = catalogCategoryId(row.category);
    const title = HOME_CATEGORY_ROWS.find((known) => known.categoryId === categoryId)?.title ?? row.title;
    return { categoryId, title, items: items(row.items) };
  }).filter((row) => row.items.length);
  const basicIds = new Set<string>();
  const basics = [...(rows.basics ?? [])].sort((a, b) => a.position - b.position).flatMap((row) => {
    const card = startBasic(row);
    if (!card || basicIds.has(card.basic.id)) return [];
    basicIds.add(card.basic.id);
    return [card];
  });
  return { offers, observed, reduced, basics, categories };
}

// Mitte der gewählten PLZ bzw. des Orts. Nach „Standort verwenden“ stehen in location die ungefähren Koordinaten
// des Handys; start_page bekommt sie nie. Deshalb hier aus PLZ und Ort bestimmt (wie bei der Eingabe, findPlace),
// gerundet und auf dem Gerät gemerkt. undefined ohne PLZ und Ort oder wenn nichts gefunden wurde.
const CENTER_KEY = 'korblo.start-center.v1';
const centers = new Map<string, Coordinates>();

export async function placeCenter(
  place: Place,
  deps: { find?: typeof findPlace; storage?: Pick<typeof AsyncStorage, 'getItem' | 'setItem'> } = {},
): Promise<Coordinates | undefined> {
  const label = placeLabel(place);
  if (!label) return undefined;
  const known = centers.get(label);
  if (known) return known;
  const storage = deps.storage ?? AsyncStorage;
  const stored = await storage.getItem(CENTER_KEY).then((value) => (value ? JSON.parse(value) as { label: string } & Coordinates : undefined)).catch(() => undefined);
  if (stored?.label === label && Number.isFinite(stored.latitude) && Number.isFinite(stored.longitude)) {
    const center = { latitude: stored.latitude, longitude: stored.longitude };
    centers.set(label, center);
    return center;
  }
  const found = await (deps.find ?? findPlace)(place);
  if (!found) return undefined;
  const center = { latitude: round2(found.latitude), longitude: round2(found.longitude) };
  centers.set(label, center);
  await storage.setItem(CENTER_KEY, JSON.stringify({ label, ...center })).catch(() => undefined);
  return center;
}

// Nur für Tests.
export function clearPlaceCenters() {
  centers.clear();
}
