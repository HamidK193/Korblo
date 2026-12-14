import { useEffect, useSyncExternalStore } from 'react';

import type { PriceObservation, Product } from '@/data/products';
import { chainTable, knownChainForRetailer, marketForRetailer, type Market } from '@/data/stores';
import { BASIC_CATEGORIES } from '@/data/basic-categories';
import { formatReferenceAmount, loadBasicOffers, type BasicOffer } from '@/lib/basics';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import type { PriceDataStatus } from '@/state/app-state';

// Standardprodukte der Liste tragen die ID ihres Produkttyps (data/product_types.json),
// z. B. milk_15 oder bananas_1kg. Für sie gilt je Kette das günstigste passende Angebot aus
// public_basic_prices als Preis. Ohne solche Angebote (Fehler, offline, kein Treffer)
// bleibt alles wie bisher: echte Artikelpreise oder, wenn es nichts gibt, Demo-Preise.

const TYPE_ID = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/;

export function isProductTypeId(id: string): boolean {
  return TYPE_ID.test(id) && !id.startsWith('gtin_');
}

type BaseAmount = { amount: number; unit: 'g' | 'ml' | 'each' };

function baseAmount(amount: number | undefined, unit: string | undefined): BaseAmount | undefined {
  if (!amount || amount <= 0 || !unit) return undefined;
  switch (unit.trim().toLowerCase()) {
    case 'g': return { amount, unit: 'g' };
    case 'kg': return { amount: amount * 1000, unit: 'g' };
    case 'ml': return { amount, unit: 'ml' };
    case 'l': return { amount: amount * 1000, unit: 'ml' };
    case 'each': case 'stk': case 'stück': return { amount, unit: 'each' };
    default: return undefined;
  }
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// Preis eines Angebots für die Menge des Listenartikels. Gleiche Packungsgröße: Packpreis.
// Andere Größe auf die Bezugsmenge des Basics: comparable_price aus der Datenbank (wie auf allen Plattformen);
// auf eine andere Menge über die Packungsmenge bzw. den Vergleichspreis je reference_amount.
// Passt die Einheit des Artikels nicht zum Typ, gilt der Artikel als Referenzmenge des Typs.
// `convertedTo` nennt die Menge, auf die umgerechnet wurde („400 g“), für „umgerechnet auf 400 g“.
export function offerPriceForItem(
  offer: Pick<BasicOffer, 'price' | 'regularPrice' | 'comparablePrice' | 'referenceAmount' | 'referenceUnit' | 'packageAmount' | 'packageUnit'>,
  product: Pick<Product, 'unit' | 'unitAmount'>,
): { price: number; regularPrice?: number; converted: boolean; convertedTo?: string } {
  const reference = baseAmount(offer.referenceAmount, offer.referenceUnit);
  const item = baseAmount(product.unitAmount, product.unit);
  const pack = baseAmount(offer.packageAmount, offer.packageUnit);
  const target = item && reference && item.unit === reference.unit ? item : reference;
  const near = (amount: number, to: number) => Math.abs(amount - to) <= to * 0.01;
  const scaled = (price: number) => ({
    price: round2(price),
    regularPrice: offer.regularPrice ? round2(offer.regularPrice * (price / offer.price)) : undefined,
    converted: true,
    convertedTo: target ? formatReferenceAmount(target.amount, target.unit) : undefined,
  });

  if (target && pack && pack.unit === target.unit && near(pack.amount, target.amount)) {
    return { price: offer.price, regularPrice: offer.regularPrice, converted: false };
  }
  if (target && reference && near(target.amount, reference.amount)) return scaled(offer.comparablePrice);
  if (target && pack && pack.unit === target.unit) return scaled((offer.price / pack.amount) * target.amount);
  if (target && reference) return scaled((offer.comparablePrice / reference.amount) * target.amount);
  return scaled(offer.comparablePrice);
}

// Passt die Packung zur Bezugsmenge des Basics (±1 %)? Sonst ist der Vergleichspreis umgerechnet.
export function packageMatchesReference(offer: Partial<Pick<BasicOffer, 'referenceAmount' | 'referenceUnit' | 'packageAmount' | 'packageUnit'>>): boolean {
  const reference = baseAmount(offer.referenceAmount, offer.referenceUnit);
  const pack = baseAmount(offer.packageAmount, offer.packageUnit);
  return Boolean(reference && pack && pack.unit === reference.unit && Math.abs(pack.amount - reference.amount) <= reference.amount * 0.01);
}

// Je Kette das günstigste Angebot nach Vergleichspreis; bei Netto je Händler (Schlüssel „netto:netto_dansk“),
// damit der Umkreis je Händler filtern kann (scopedToNearby in lib/pricing.ts). Preise nur mit Händler-App
// zählen erst, wenn die Kette kein anderes Angebot hat; bei Gleichstand gewinnt die neuere Beobachtung.
function compareOffers(left: BasicOffer, right: BasicOffer): number {
  return Number(left.requiresApp) - Number(right.requiresApp)
    || left.comparablePrice - right.comparablePrice
    || right.observedAt.localeCompare(left.observedAt);
}

// Kette eines Basics-Angebots: aus chain_name (ein Name je Kette, Datenseite 14.12.2026), ohne ihn aus dem
// Händlernamen. Den Händler einer Kette mit mehreren Händlern (Netto) nennt retailer_id, sonst der Händlername;
// ihn braucht der Umkreis je Händler, angezeigt wird nur die Kette (scopedToNearby behält einen Preis je Kette).
// Die Namen der Ketten in data/chains.json sind dieselben wie chain_name.
export function basicMarket(offer: Pick<BasicOffer, 'chainName' | 'retailerName' | 'retailerId'>): Market | undefined {
  const byRetailer = marketForRetailer(offer.retailerName);
  const market = offer.chainName && knownChainForRetailer(offer.chainName) ? marketForRetailer(offer.chainName) : byRetailer;
  if (!market) return undefined;
  const members = chainTable.find((chain) => chain.id === market.chainId)?.members ?? [];
  const member = members.find((item) => item.retailerId === offer.retailerId)?.retailerId
    ?? (byRetailer?.chainId === market.chainId ? byRetailer.member : undefined);
  return member ? { chainId: market.chainId, member } : { chainId: market.chainId };
}

export function cheapestOfferPerChain(offers: readonly BasicOffer[]): Map<string, BasicOffer> {
  const best = new Map<string, BasicOffer>();
  for (const offer of offers) {
    const market = basicMarket(offer);
    if (!market) continue;
    const key = market.member ? `${market.chainId}:${market.member}` : market.chainId;
    const current = best.get(key);
    if (!current || compareOffers(offer, current) < 0) best.set(key, offer);
  }
  return best;
}

// Preisbeobachtungen je Kette für einen Listenartikel, mit dem konkreten Artikel als offerName.
// Alles in einer Zeile gehört zu derselben Beobachtung: Ist der Preis auf die Menge des Listenartikels
// umgerechnet, steht das dabei („umgerechnet auf 250 g aus 500 g für 1,98 €“), damit nie eine
// Packungsgröße neben dem Preis einer anderen steht.
export function basicObservations(product: Pick<Product, 'unit' | 'unitAmount'>, offers: readonly BasicOffer[]): PriceObservation[] {
  return [...cheapestOfferPerChain(offers).values()].flatMap((offer) => {
    const market = basicMarket(offer);
    if (!market) return [];
    const { price, regularPrice, converted, convertedTo } = offerPriceForItem(offer, product);
    const name = productTitle({ brand: offer.brandName ?? '', name: offer.productName });
    const paid = offer.packageLabel ? `${offer.packageLabel} für ${formatEuro(offer.price)}` : formatEuro(offer.price);
    const observed = converted ? `umgerechnet ${convertedTo ? `auf ${convertedTo} ` : ''}aus ${paid}` : undefined;
    const details = [observed, offer.requiresApp ? 'App-Preis' : undefined].filter(Boolean).join(', ');
    return [{
      // Nur echte Beobachtungs-IDs (UUID), keine Ersatz-Schlüssel.
      id: /^[0-9a-f-]{36}$/.test(offer.id) ? offer.id : undefined,
      storeId: market.chainId,
      member: market.member,
      price,
      regularPrice,
      source: 'Basics',
      observedAt: offer.observedAt,
      validUntil: offer.validUntil,
      isOffer: offer.isOffer,
      demo: false,
      offerName: details ? `${name} (${details})` : name,
      convertedTo: converted ? convertedTo : undefined,
    }];
  });
}

// „Nudeln Hartweizen · 500 g“ → „Nudeln Hartweizen“, „Bananen (je kg)“ → „Bananen“.
export function typeName(basicName: string | undefined): string | undefined {
  const name = basicName?.split(' · ')[0].replace(/\s*\([^)]*\)\s*$/, '').trim();
  return name || undefined;
}

// Produkt für einen Basics-Typ ohne eigenes Standardprodukt (z. B. „Quark · 500 g“), damit er wie
// jedes andere Produkt aussieht und auf die Liste kann. Name, Menge und Kategorie kommen aus dem Typ,
// das Bild aus den KI-Bildern der Basics (ProductImage); die Preise ergänzt withBasicPrices.
export function basicTypeProduct(offer: Pick<BasicOffer, 'basicType' | 'basicName' | 'referenceAmount' | 'referenceUnit'>): Product {
  const unit = offer.referenceUnit.trim().toLowerCase();
  const [productUnit, unitAmount]: [Product['unit'], number] = unit === 'g'
    ? ['kg', offer.referenceAmount / 1000]
    : unit === 'ml'
      ? ['l', offer.referenceAmount / 1000]
      : ['Stk', offer.referenceAmount];
  return {
    id: offer.basicType,
    name: typeName(offer.basicName) ?? offer.basicName,
    brand: '',
    categoryId: BASIC_CATEGORIES[offer.basicType] ?? 'sonstiges',
    packageSize: formatReferenceAmount(offer.referenceAmount, offer.referenceUnit),
    unitAmount,
    unit: productUnit,
    imageUrl: '',
    prices: [],
    history: [],
  };
}

// Standardprodukt mit Basics-Preisen: markenübergreifend, deshalb ohne Demo-Marke und ohne Angaben
// eines einzelnen Artikels (Barcode, Nährwerte, Produktquelle), die nicht zu jedem Angebot passen.
// Echte Beobachtungen anderer Ketten bleiben erhalten; Demo-Preise fallen weg, sobald es echte gibt.
const memo = new WeakMap<readonly BasicOffer[], WeakMap<Product, Product>>();
export function withBasicPrices(product: Product, offers: readonly BasicOffer[] | undefined): Product {
  if (!offers?.length) return product;
  let byProduct = memo.get(offers);
  if (!byProduct) {
    byProduct = new WeakMap();
    memo.set(offers, byProduct);
  }
  const cached = byProduct.get(product);
  if (cached) return cached;
  const basics = basicObservations(product, offers);
  const covered = new Set(basics.map((price) => price.storeId));
  const prices = [...basics, ...product.prices.filter((price) => !price.demo && !covered.has(price.storeId))];
  // Der Listenartikel ist ein Produkttyp („Nudeln Hartweizen“), keine Marke und keine Sorte:
  // so passt der Name zu jedem Angebot, das der Typ zulässt (z. B. Maccheroni statt Spaghetti).
  const name = typeName(offers[0].basicName) ?? product.name;
  const result = basics.length
    ? { ...product, brand: '', name, prices, history: [], gtin: undefined, info: undefined, productSourcePage: undefined }
    : product;
  byProduct.set(product, result);
  return result;
}

// Echte Preise im Spiel: Preisdaten geladen (live oder aus dem Zwischenspeicher) oder ein Artikel
// der Liste hat schon eine echte Beobachtung (z. B. aus den Basics). Dann zählen Demo-Preise nicht
// mehr für Summe, Marktempfehlung und Ersparnis; ohne echte Daten bleibt der reine Demo-Modus.
export function usesRealPrices(kind: PriceDataStatus['kind'], listProducts: readonly Pick<Product, 'prices'>[]): boolean {
  return kind === 'live' || kind === 'cached' || listProducts.some((product) => product.prices.some((price) => !price.demo));
}

// Produkt ohne Demo-Preise: der Artikel hat in diesen Märkten dann „kein Preis“ wie jeder fehlende.
const withoutDemoMemo = new WeakMap<Product, Product>();
export function withoutDemoPrices(product: Product): Product {
  if (!product.prices.some((price) => price.demo)) return product;
  const cached = withoutDemoMemo.get(product);
  if (cached) return cached;
  const result = { ...product, prices: product.prices.filter((price) => !price.demo) };
  withoutDemoMemo.set(product, result);
  return result;
}

// Gemeinsamer Zwischenspeicher, damit Start, Liste und Einkaufsmodus nur einmal laden.
// Ein neuer refreshKey (z. B. nach dem Neuladen der Preise) lädt neu; alte Werte bleiben bis dahin sichtbar.
// Schlägt das Laden fehl, gilt der Typ als geladen (ohne Angebote, die App zeigt dann die übrigen
// Preise) und wird nach RETRY_MS beim nächsten Öffnen erneut versucht.
//
// Jede Änderung ersetzt `store` durch ein neues Objekt. Der React Compiler merkt sich Ergebnisse,
// solange sich die Eingaben nicht ändern; liest eine Komponente veränderliche Modul-Variablen,
// sieht er neue Angebote nicht (so blieb die Liste früher auf Demo-Preisen, während der später
// geöffnete Einkaufsmodus schon echte Preise zeigte).
type Entry = { key: string; offers: BasicOffer[]; failedAt?: number };
type Store = { entries: ReadonlyMap<string, Entry> };
const RETRY_MS = 30_000;
let store: Store = { entries: new Map() };
const pending = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => store;

function update(change: (entries: Map<string, Entry>) => void) {
  const entries = new Map(store.entries);
  change(entries);
  store = { entries };
  listeners.forEach((listener) => listener());
}

const stale = (id: string, key: string, now: number) => {
  const entry = store.entries.get(id);
  return !entry || entry.key !== key || (entry.failedAt !== undefined && now - entry.failedAt > RETRY_MS);
};

async function ensure(ids: string[], key: string, load: typeof loadBasicOffers) {
  const now = Date.now();
  const todo = ids.filter((id) => stale(id, key, now) && !pending.has(`${key}|${id}`));
  if (!todo.length) return;
  todo.forEach((id) => pending.add(`${key}|${id}`));
  const results = await Promise.all(todo.map((id): Promise<{ offers: BasicOffer[]; failedAt?: number }> =>
    load(id, undefined, { throwOnError: true })
      .then((offers) => ({ offers }))
      .catch(() => ({ offers: [] as BasicOffer[], failedAt: Date.now() }))));
  update((entries) => {
    todo.forEach((id, index) => {
      pending.delete(`${key}|${id}`);
      // Ein Fehler überschreibt keine schon geladenen Angebote.
      const previous = entries.get(id);
      const result = results[index];
      entries.set(id, result.failedAt && previous?.offers.length ? { ...previous, failedAt: result.failedAt } : { key, ...result });
    });
  });
}

export type BasicOffersLookup = ((id: string) => BasicOffer[] | undefined) & { loading: boolean };

export function useBasicOffers(ids: readonly string[], refreshKey = '', load: typeof loadBasicOffers = loadBasicOffers): BasicOffersLookup {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  const wanted = [...new Set(ids.filter(isProductTypeId))].sort().join(',');
  useEffect(() => {
    if (wanted) void ensure(wanted.split(','), refreshKey, load);
  }, [wanted, refreshKey, load]);
  const list = wanted ? wanted.split(',') : [];
  // „Lädt“, solange für einen Typ noch nie eine Antwort da war (auch vor dem ersten Anstoßen).
  const loading = list.some((id) => !current.entries.has(id));
  return Object.assign((id: string) => current.entries.get(id)?.offers, { loading });
}

// Nur für Tests: Zwischenspeicher leeren.
export function resetBasicOffersCache() {
  pending.clear();
  update((entries) => entries.clear());
}
