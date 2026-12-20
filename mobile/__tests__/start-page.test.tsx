import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import type { BasicOffer, BasicSummary } from '@/lib/basics';
import {
  clearPlaceCenters, clearStartPageCache, loadStartPage, mapStartPage, placeCenter, startParams, START_CACHE_MS,
  type StartPageResponse,
} from '@/lib/start-page';

// Synthetische Testdaten für die RPC start_page (docs/START_RPC.md) und den Rückfall auf die alten Reihen.

type Row = Record<string, unknown>;
const article = (id: string, extra: Row = {}): Row => ({
  article_id: id, product_id: `p_${id}`, name: `Artikel ${id}`, brand_name: 'Testmarke', package_label: '500 g',
  category: 'Vorrat', image_thumb_url: `https://img.test/${id}-t.png`, image_url: `https://img.test/${id}.png`,
  image_kind: 'packshot', price: 1.29, regular_price: 1.99, discount_percent: 35, offer_type: 'sale', requires_app: false,
  app_name: null, unit_price: 2.58, unit: 'kg', valid_until: '2026-12-19', observed_at: '2026-12-14T07:30:00+00:00',
  chain_id: 'lidl', chain_name: 'Lidl', ...extra,
});
const basicRow = (index: number, extra: Row = {}): Row => ({
  basic_type: `basic_${index}`, basic_name: `Basic ${index} · 500 g`, reference_amount: 500, reference_unit: 'g',
  thumb_url: `https://img.test/b${index}-t.png`, image_url: `https://img.test/b${index}.png`, image_kind: 'ai_packshot',
  comparable_price: 0.69, price: 1.04, package_label: '750 g', converted: true, observed_at: '2026-12-13T10:00:00+00:00',
  chain_id: 'aldi', chain_name: 'Aldi Süd', chain_count: 5, position: index, ...extra,
});
const range = (prefix: string, count: number, extra: Row = {}) => Array.from({ length: count }, (_, index) => article(`${prefix}${index}`, extra));
const CATEGORIES = [
  ['Obst & Gemüse', 'Obst & Gemüse'], ['Milch, Molkerei & Eier', 'Molkerei'], ['Fleisch, Wurst & Fisch', 'Fleisch & Wurst'], ['Getränke', 'Getränke'],
] as const;
// Volle Antwort: je Reihe 16 (Start zeigt 12, 4 rücken bei Bildfehlern nach).
const fullResponse = (): StartPageResponse => ({
  rows: {
    offers: range('offer', 16),
    observed: [],
    basics: Array.from({ length: 16 }, (_, index) => basicRow(index)),
    reduced: range('reduced', 16),
    categories: CATEGORIES.map(([category, title], index) => ({ category, title, items: range(`cat${index}-`, 16, { category, offer_type: 'regular', regular_price: null }) })),
  },
} as unknown as StartPageResponse);

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
const mockOpenStartGate = jest.fn();
jest.mock('@/lib/start-gate', () => ({ START_GATE_AFTER_ANSWER_MS: 3_000, openStartGate: (...args: unknown[]) => mockOpenStartGate(...args) }));
const mockFindPlace = jest.fn();
jest.mock('@/lib/place', () => ({ ...jest.requireActual('@/lib/place'), findPlace: (...args: unknown[]) => mockFindPlace(...args) }));

describe('start_page: Antwort → Reihen', () => {
  test('rows are full: 16 per row, four category rows with app ids and titles, basics in position order', () => {
    const page = mapStartPage(fullResponse());
    expect(page.offers).toHaveLength(16);
    expect(page.reduced).toHaveLength(16);
    expect(page.basics).toHaveLength(16);
    expect(page.categories.map((row) => [row.categoryId, row.title, row.items.length])).toEqual([
      ['obst-gemuese', 'Obst & Gemüse', 16], ['molkerei-eier', 'Molkerei', 16], ['fleisch-fisch', 'Fleisch & Wurst', 16], ['getraenke', 'Getränke', 16],
    ]);
  });

  test('an article card carries exactly the shown price with chain, day and offer', () => {
    const [item] = mapStartPage({ rows: { offers: [article('a1', { image_kind: 'produce', category: 'Obst & Gemüse' })] } } as unknown as StartPageResponse).offers;
    expect(item.product).toMatchObject({
      id: 'a1', name: 'Artikel a1', brand: 'Testmarke', packageSize: '500 g', unitAmount: 0.5, unit: 'kg', categoryId: 'obst-gemuese',
      imageUrl: 'https://img.test/a1.png', imageThumbUrl: 'https://img.test/a1-t.png', imageAi: true, imageKind: 'produce',
    });
    expect(item.product.prices).toEqual([item.price]);
    expect(item.price).toEqual({
      storeId: 'lidl', price: 1.29, regularPrice: 1.99, source: 'Korblo', observedAt: '2026-12-14', validUntil: '2026-12-19', isOffer: true, demo: false,
    });
  });

  test('a basic card: comparable price, „umgerechnet auf“, markets and image from the answer', () => {
    const [card] = mapStartPage({ rows: { basics: [basicRow(1, { image_kind: 'produce' })] } } as unknown as StartPageResponse).basics;
    expect(card).toMatchObject({
      basic: { id: 'basic_1', name: 'Basic 1 · 500 g', referenceAmount: 500, referenceUnit: 'g' },
      best: { storeId: 'aldi', price: 0.69, observedAt: '2026-12-13', convertedTo: '500 g', demo: false },
      markets: 5, imageUrl: 'https://img.test/b1-t.png', imageKind: 'produce',
    });
    expect(card.product.prices).toEqual([card.best]);
  });

  test('nothing twice: an article only in the first row, a basic only once', () => {
    const page = mapStartPage({ rows: {
      offers: [article('x'), article('y')],
      reduced: [article('x'), article('z')],
      categories: [{ category: 'Getränke', title: 'Getränke', items: [article('y'), article('w')] }],
      basics: [basicRow(1), basicRow(1)],
    } } as unknown as StartPageResponse);
    const ids = [...page.offers, ...page.reduced, ...page.categories.flatMap((row) => row.items)].map((item) => item.product.id);
    expect(ids).toEqual(['x', 'y', 'z', 'w']);
    expect(page.basics).toHaveLength(1);
  });

  test('without a standard chain, image or price a card is left out; empty category rows drop', () => {
    const page = mapStartPage({ rows: {
      offers: [article('dm', { chain_id: 'dm', chain_name: 'dm' }), article('noimg', { image_url: null, image_thumb_url: null }), article('free', { price: 0 }), article('ok')],
      categories: [{ category: 'Getränke', title: 'Getränke', items: [article('rossmann', { chain_id: 'rossmann' })] }],
      basics: [basicRow(1, { chain_id: 'budni' }), basicRow(2, { thumb_url: null, image_url: null }), basicRow(3)],
    } } as unknown as StartPageResponse);
    expect(page.offers.map((item) => item.product.id)).toEqual(['ok']);
    expect(page.categories).toEqual([]);
    expect(page.basics.map((card) => card.basic.id)).toEqual(['basic_3']);
  });
});

describe('start_page: Anfrage', () => {
  beforeEach(() => {
    clearStartPageCache();
    mockRpc.mockReset();
  });

  test('parameters: PLZ centre rounded to 2 decimals, radius, my markets sorted, app prices as today', () => {
    expect(startParams({ latitude: 53.55108, longitude: 9.99368 }, 10, ['rewe', 'aldi', 'lidl'])).toEqual({
      p_lat: 53.55, p_lon: 9.99, p_radius_km: 10, p_chains: ['aldi', 'lidl', 'rewe'], p_include_app: true,
    });
    expect(startParams({ latitude: 48.7758, longitude: 9.1829 }, 80, []).p_radius_km).toBe(50);
    expect(startParams({ latitude: 48.7758, longitude: 9.1829 }, 5, []).p_chains).toBeNull();
  });

  test('one answer serves 10 minutes; running requests are shared', async () => {
    mockRpc.mockResolvedValue({ data: fullResponse(), error: null });
    const params = startParams({ latitude: 53.55, longitude: 9.99 }, 5, ['lidl']);
    let now = 1_000_000;
    const [first, second] = await Promise.all([loadStartPage(params, () => now), loadStartPage(params, () => now)]);
    expect(first).toBe(second);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('start_page', params);
    now += START_CACHE_MS - 1;
    await loadStartPage(params, () => now);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    now += 1;
    await loadStartPage(params, () => now);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  test('statement timeout 57014: two retries after 0.8 s and 1.6 s, then the request fails', async () => {
    jest.useFakeTimers();
    try {
      mockRpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } });
      const result = loadStartPage(startParams({ latitude: 53.55, longitude: 9.99 }, 5, ['lidl'])).catch((error: Error) => error);
      await act(async () => { await jest.advanceTimersByTimeAsync(799); });
      expect(mockRpc).toHaveBeenCalledTimes(1);
      await act(async () => { await jest.advanceTimersByTimeAsync(1); });
      expect(mockRpc).toHaveBeenCalledTimes(2);
      await act(async () => { await jest.advanceTimersByTimeAsync(1600); });
      expect(mockRpc).toHaveBeenCalledTimes(3);
      expect(await result).toBeInstanceOf(Error);
    } finally {
      jest.useRealTimers();
    }
  });

  test('the centre comes from PLZ and place, never from the stored position; it is remembered on the device', async () => {
    clearPlaceCenters();
    await AsyncStorage.clear();
    mockFindPlace.mockReset().mockResolvedValue({ plz: '20095', city: 'Hamburg', latitude: 53.55108, longitude: 10.00012 });
    expect(await placeCenter({ plz: '20095', city: 'Hamburg' })).toEqual({ latitude: 53.55, longitude: 10 });
    expect(mockFindPlace).toHaveBeenCalledWith({ plz: '20095', city: 'Hamburg' });
    // Nach dem Neustart aus dem Gerätespeicher, ohne erneute Suche.
    clearPlaceCenters();
    expect(await placeCenter({ plz: '20095', city: 'Hamburg' })).toEqual({ latitude: 53.55, longitude: 10 });
    expect(mockFindPlace).toHaveBeenCalledTimes(1);
    expect(await placeCenter({ plz: '', city: '' })).toBeUndefined();
  });
});

// Startseite: Reihen aus start_page, sonst wie bisher aus allen Preisen.
const localItem = (id: string, price: number, regularPrice?: number): Product => ({
  id, name: `Lokal ${id}`, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg',
  imageUrl: 'https://img.test/p.png', history: [],
  prices: [{ storeId: 'lidl', price, regularPrice, source: 'Open Prices', observedAt: '2026-12-08', demo: false }],
});
let mockProducts: Product[] = [];
jest.mock('@/data/products', () => ({
  ...jest.requireActual('@/data/products'),
  productsFor: () => mockProducts,
  getProduct: (id: string) => mockProducts.find((product) => product.id === id),
}));
const mockState = {
  activeStoreIds: ['lidl', 'aldi', 'rewe'], nearby: null, storesFromOsm: true,
  location: { plz: '20095', city: 'Hamburg', radiusKm: 5, latitude: 53.5612, longitude: 9.9871 },
  unreadCount: 0, priceData: { kind: 'live', loadedAt: '2026-12-14T08:00:00.000Z', reloading: false },
  reloadPrices: jest.fn(), tutorialHint: false, markTutorialSeen: jest.fn(), addToCart: jest.fn(), favorites: [] as string[], stores: [],
  trips: [], cart: [], lists: [], activeListId: 'main', getStore: (id: string) => ({ id, name: id }), setActiveList: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/use-basket', () => ({
  useListPlan: () => ({ plan: undefined, products: [], loading: false }),
  usePricedProducts: () => ({ products: [], find: () => undefined, loading: false }),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@/lib/ki-basic-images', () => {
  const image = { source: { uri: 'https://img.test/b.png' }, thumb: { uri: 'https://img.test/b-thumb.png' } };
  const map = new Map([['local_basic', image] as const]);
  return { useKiBasicImage: (id: string) => map.get(id), useKiBasicImages: () => map };
});
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), navigate: jest.fn() };
  return { router, useRouter: () => router, Link: ({ children }: { children: React.ReactNode }) => children };
});
const mockLocalBasics: BasicSummary[] = [{
  id: 'local_basic', name: 'Lokales Basic · 500 g', referenceAmount: 500, referenceUnit: 'g', offerCount: 1, retailerCount: 1, minComparablePrice: 0.5,
}];
const mockLocalOffers: Record<string, BasicOffer[]> = { local_basic: [{
  id: 'o1', basicType: 'local_basic', basicName: 'Lokales Basic · 500 g', productName: 'Artikel', brandName: 'Milbona', retailerName: 'Lidl',
  price: 0.79, comparablePrice: 0.79, referenceAmount: 500, referenceUnit: 'g', packageAmount: 500, packageUnit: 'g', packageLabel: '500 g',
  observedAt: '2026-12-08', requiresApp: false,
} as BasicOffer] };
const mockLoadBasicSummaries = jest.fn(async () => mockLocalBasics);
jest.mock('@/lib/basics', () => ({
  ...jest.requireActual('@/lib/basics'),
  loadBasicSummaries: () => mockLoadBasicSummaries(),
  loadAllBasicOffers: async () => mockLocalOffers,
}));

import StartScreen from '@/app/(tabs)/index';

const rowIds = (title: string) => (screen.getByTestId(`home-row-${title}`).props.data as { product?: Product; basic?: { id: string } }[])
  .map((item) => item.product?.id ?? item.basic?.id);

describe('Startseite mit start_page', () => {
  beforeEach(async () => {
    clearStartPageCache();
    clearPlaceCenters();
    await AsyncStorage.clear();
    mockRpc.mockReset();
    mockLoadBasicSummaries.mockClear();
    mockOpenStartGate.mockClear();
    mockFindPlace.mockReset().mockResolvedValue({ plz: '20095', city: 'Hamburg', latitude: 53.5511, longitude: 9.9937 });
    mockProducts = [localItem('lokal-angebot', 1, 2), localItem('lokal-preis', 0.5)];
  });

  // UX v3: Angebote und starke Rabatte in einer Reihe, keine Kategorie-Reihen mehr (docs/UX_V3_EINFACH.md, „Start“).
  test('rows from one request: 12 cards per row, nothing twice, PLZ centre instead of the phone position', async () => {
    mockRpc.mockResolvedValue({ data: fullResponse(), error: null });
    await render(<StartScreen />);
    await screen.findByTestId('home-row-Günstig in deiner Nähe');

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('start_page', { p_lat: 53.55, p_lon: 9.99, p_radius_km: 5, p_chains: ['aldi', 'lidl', 'rewe'], p_include_app: true });
    for (const title of ['Angebote in deiner Nähe', 'Günstig in deiner Nähe']) expect(rowIds(title)).toHaveLength(12);
    for (const gone of ['Stark reduziert', 'Obst & Gemüse', 'Molkerei', 'Fleisch & Wurst', 'Getränke']) {
      expect(screen.queryByTestId(`home-row-${gone}`)).not.toBeOnTheScreen();
    }
    const articles = rowIds('Angebote in deiner Nähe');
    expect(new Set(articles).size).toBe(articles.length);
    expect(articles).not.toContain('lokal-angebot');
    // Die Basics kommen aus derselben Antwort, nicht aus den alten Abfragen.
    expect(mockLoadBasicSummaries).not.toHaveBeenCalled();
    // Alle Preise laden 3 s nach der Antwort (lib/start-gate.ts).
    expect(mockOpenStartGate).toHaveBeenCalledWith(3_000);
  });

  test('an article from the answer can go into the Korb before all prices are loaded', async () => {
    mockRpc.mockResolvedValue({ data: fullResponse(), error: null });
    await render(<StartScreen />);
    await screen.findByTestId('home-row-Günstig in deiner Nähe');
    await fireEvent.press(screen.getByRole('button', { name: 'Testmarke Artikel offer0 in den Korb legen' }));
    expect(mockState.addToCart).toHaveBeenCalledWith('offer0');
    const { catalogProducts } = jest.requireActual('@/data/products') as typeof import('@/data/products');
    expect(catalogProducts.find((product) => product.id === 'offer0')?.prices).toHaveLength(1);
  });

  test('fallback: after an error Start builds the rows from all prices as before', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'function not found' } });
    await render(<StartScreen />);
    await screen.findByTestId('home-row-Günstig in deiner Nähe');

    expect(rowIds('Angebote in deiner Nähe')).toEqual(['lokal-angebot']);
    expect(rowIds('Günstig in deiner Nähe')).toEqual(['local_basic']);
    expect(mockLoadBasicSummaries).toHaveBeenCalled();
    // Nach dem Fehler laden alle Preise sofort.
    expect(mockOpenStartGate).toHaveBeenCalledWith();
    expect(mockOpenStartGate).not.toHaveBeenCalledWith(3_000);
  });

  test('fallback without a known place: no request, rows as before', async () => {
    mockFindPlace.mockResolvedValue(undefined);
    await render(<StartScreen />);
    await screen.findByTestId('home-row-Günstig in deiner Nähe');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(rowIds('Angebote in deiner Nähe')).toEqual(['lokal-angebot']);
  });
});
