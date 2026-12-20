import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import type { BasicOffer, BasicSummary } from '@/lib/basics';
import { planForList } from '@/lib/list-plan';
import { clearOftenBought, noteBought } from '@/lib/often-bought';
import { clearRecentProducts, rememberViewedProduct } from '@/lib/recent-products';

// Synthetische Testdaten: Produkte mit Preisen in Lidl, Aldi und Rewe.
// Mit Foto, weil Start nur Karten mit Bild zeigt; ohne Foto: imageUrl ''.
const item = (id: string, price: number, regularPrice?: number, observedAt = '2026-12-08', categoryId = 'vorrat', imageUrl = 'https://img.test/p.png'): Product => ({
  id, name: `Artikel ${id}`, brand: 'TEST', categoryId, packageSize: '500 g', unitAmount: 0.5, unit: 'kg',
  imageUrl, history: [],
  prices: [{ storeId: 'lidl', price, regularPrice, source: 'Open Prices', observedAt, demo: false }],
});

let mockProducts: Product[] = [];
jest.mock('@/data/products', () => ({
  ...jest.requireActual('@/data/products'),
  productsFor: () => mockProducts,
  getProduct: (id: string) => mockProducts.find((product) => product.id === id),
}));

const baseState = {
  activeStoreIds: ['lidl', 'aldi', 'rewe'],
  nearby: null,
  storesFromOsm: true,
  location: { plz: '10115', city: 'Berlin', radiusKm: 10 },
  unreadCount: 0,
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false },
  reloadPrices: jest.fn(),
  tutorialHint: false as false | 'new',
  markTutorialSeen: jest.fn(),
  addToCart: jest.fn(),
  favorites: [] as string[],
  stores: [] as { id: string; name: string; distanceKm: number; branchCount: number }[],
  trips: [] as { storeId: string; storeIds?: string[] }[],
  cart: [] as { productId: string; quantity: number }[],
  lists: [{ id: 'main', name: 'Einkauf', emoji: '🛒', lines: [], checked: [], createdAt: '2026-12-01' }] as {
    id: string; name: string; emoji: string; lines: { productId: string; quantity: number }[]; checked: string[]; createdAt: string;
  }[],
  activeListId: 'main',
  planChoices: {},
  getStore: (id: string) => ({ id, name: ({ lidl: 'Lidl', aldi: 'Aldi', rewe: 'Rewe' } as Record<string, string>)[id] ?? id }),
  setActiveList: jest.fn(),
};
let mockState = { ...baseState };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
// Korb-Karte: Plan des aktuellen Korbs aus dem Test; gespeicherte Körbe rechnen mit den Testpreisen.
let mockPlan: ReturnType<typeof planForList>;
let mockListPrices: Product[] | undefined;
jest.mock('@/lib/use-basket', () => ({
  useListPlan: () => ({ plan: mockPlan, products: [], loading: false }),
  usePricedProducts: (ids: string[]) => ({
    products: ids.flatMap((id) => (mockListPrices ?? mockProducts).filter((product) => product.id === id)),
    loading: false,
  }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// Bild als View mit onError, damit ein Test einen Ladefehler auslösen kann.
jest.mock('expo-image', () => ({
  Image: ({ onError }: { onError?: () => void }) => require('react').createElement(require('react-native').View, { testID: 'start-image', onError }),
}));
// Freigegebene KI-Bilder für alle Basics der Testdaten.
jest.mock('@/lib/ki-basic-images', () => {
  const image = { source: { uri: 'https://img.test/b.png' }, thumb: { uri: 'https://img.test/b-thumb.png' } };
  const map = new Map(Array.from({ length: 14 }, (_, index) => [`basic_${index}`, image] as const));
  return { useKiBasicImage: (id: string) => map.get(id), useKiBasicImages: () => map };
});
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), navigate: jest.fn() };
  return {
    router,
    useRouter: jest.fn(() => router),
    Link: ({ children }: { children: React.ReactNode }) => children,
  };
});

// 14 Basics mit einem echten Lidl-Angebot: die Reihe zeigt höchstens 12.
const mockBasics: BasicSummary[] = Array.from({ length: 14 }, (_, index) => ({
  id: `basic_${index}`, name: `Basic ${index} · 500 g`, referenceAmount: 500, referenceUnit: 'g',
  offerCount: 1, retailerCount: 1, minComparablePrice: 0.5, newestObservedAt: '2026-12-08',
}));
const mockOffers: Record<string, BasicOffer[]> = Object.fromEntries(mockBasics.map((basic) => [basic.id, [{
  id: `offer-${basic.id}`, basicType: basic.id, basicName: basic.name, productName: 'Artikel', brandName: 'Milbona',
  retailerName: 'Lidl', retailerKey: 'lidl', price: 0.79, comparablePrice: 0.79, referenceAmount: 500, referenceUnit: 'g',
  packageAmount: 500, packageUnit: 'g', packageLabel: '500 g', observedAt: '2026-12-08', requiresApp: false,
}]]));
jest.mock('@/lib/basics', () => ({
  ...jest.requireActual('@/lib/basics'),
  loadBasicSummaries: async () => mockBasics,
  loadAllBasicOffers: async () => mockOffers,
}));

import { router, useRouter } from 'expo-router';

import StartScreen from '@/app/(tabs)/index';

const FOOTER = 'Preise sind Beobachtungen und können je Filiale abweichen.';

// Alle Texte in der Reihenfolge auf dem Bildschirm.
type Node = { children: (Node | string)[] };
function texts(node: Node = screen.container as unknown as Node): string[] {
  return node.children.flatMap((child) => (typeof child === 'string' ? [child] : texts(child)));
}

const rowData = (title: string) => (screen.getByTestId(`home-row-${title}`).props.data as unknown[]);

async function renderStart(basicsTitle = 'Günstig in deiner Nähe') {
  await render(<StartScreen />);
  // Basics laden im Hintergrund.
  await screen.findByText(basicsTitle);
}

beforeEach(async () => {
  mockState = { ...baseState };
  mockPlan = undefined;
  mockListPrices = undefined;
  mockProducts = [
    ...Array.from({ length: 15 }, (_, index) => item(`deal${index}`, 1 + index / 10, 3)),
    item('plain', 0.5),
  ];
  await act(async () => {
    clearRecentProducts();
    clearOftenBought();
  });
});

// UX v3 (docs/UX_V3_EINFACH.md, „Start“): erster Bildschirm Kopf, „Dein Korb“, „Oft gekauft“, Angebote; darunter
// Kategorien, Basics und Fußbereich. Die übrigen Reihen der alten Startseite entfallen.
test('sections in the order of UX v3; the old rows are gone', async () => {
  await act(async () => rememberViewedProduct(item('plain', 0.5)));
  await renderStart();

  const order = texts();
  const at = (text: string) => order.indexOf(text);
  expect(at('Dein Korb')).toBeGreaterThan(-1);
  expect(at('Dein Korb')).toBeLessThan(at('Oft gekauft'));
  expect(at('Oft gekauft')).toBeLessThan(at('Angebote in deiner Nähe'));
  expect(at('Angebote in deiner Nähe')).toBeLessThan(at('Kategorien'));
  expect(at('Kategorien')).toBeLessThan(at('Obst'));
  expect(at('Obst')).toBeLessThan(at('Günstig in deiner Nähe'));
  expect(at('Günstig in deiner Nähe')).toBeLessThan(at(FOOTER));
  for (const gone of ['Stark reduziert', 'Hilf mit', 'Märkte in deiner Nähe', 'Deine Favoriten', 'Zuletzt angesehen', 'Gerade beobachtet']) {
    expect(screen.queryByText(gone)).not.toBeOnTheScreen();
  }
  expect(screen.queryByTestId('home-row-Molkerei')).not.toBeOnTheScreen();
});

test('at most 12 cards per row', async () => {
  await renderStart();
  expect(rowData('Angebote in deiner Nähe')).toHaveLength(12);
  expect(rowData('Günstig in deiner Nähe')).toHaveLength(12);
});

test('"Oft gekauft" is missing without history, favourites or viewed products', async () => {
  await renderStart();
  expect(screen.queryByText('Oft gekauft')).not.toBeOnTheScreen();
});

test('"Gerade beobachtet" appears only when there are no offers', async () => {
  mockProducts = [item('a', 1), item('b', 2, undefined, '2026-12-09')];
  await renderStart();
  expect(screen.queryByText('Angebote in deiner Nähe')).not.toBeOnTheScreen();
  expect(screen.getByText('Gerade beobachtet')).toBeOnTheScreen();
  // Neueste Beobachtung zuerst.
  expect((rowData('Gerade beobachtet') as { product: Product }[]).map(({ product }) => product.id)).toEqual(['b', 'a']);
});

test('without a location only the card "Standort festlegen" is shown', async () => {
  mockState = { ...baseState, storesFromOsm: false, tutorialHint: 'new', priceData: { kind: 'offline', loadedAt: undefined as unknown as string, reloading: false } };
  await renderStart('Günstige Basics');
  expect(screen.getByText('Standort festlegen')).toBeOnTheScreen();
  // Kein Versprechen „Preise in deiner Nähe“ (docs/MARKETING.md, Abschnitt 1).
  expect(screen.getByText('Gib deine PLZ ein, dann zeigt Korblo die Märkte in deiner Nähe. Ohne Standort siehst du Preise aus ganz Deutschland.')).toBeOnTheScreen();
  expect(screen.queryByText(/Preise aus deiner Nähe/)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'PLZ eingeben' })).toBeOnTheScreen();
  expect(screen.queryByText(/Keine Verbindung/)).not.toBeOnTheScreen();
  expect(screen.queryByText('Kurze Einführung')).not.toBeOnTheScreen();
});

test('"in deiner Nähe" only with a location: without one the rows are "Angebote der Woche" and "Günstige Basics"', async () => {
  mockState = { ...baseState, storesFromOsm: false };
  await renderStart('Günstige Basics');
  expect(screen.getByText('Angebote der Woche')).toBeOnTheScreen();
  expect(screen.queryByText('Angebote in deiner Nähe')).not.toBeOnTheScreen();
  expect(screen.queryByText('Günstig in deiner Nähe')).not.toBeOnTheScreen();
  expect(rowData('Angebote der Woche')).toHaveLength(12);
});

test('without markets the card "Keine Märkte gewählt" replaces the data hint', async () => {
  mockState = { ...baseState, activeStoreIds: [], priceData: { kind: 'offline', loadedAt: undefined as unknown as string, reloading: false } };
  await render(<StartScreen />);
  expect(screen.getByText('Keine Märkte gewählt')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Märkte wählen' })).toBeOnTheScreen();
  expect(screen.queryByText(/Keine Verbindung/)).not.toBeOnTheScreen();
});

test('with demo data: one data hint at the top, no demo box at the end, no tutorial card', async () => {
  mockState = { ...baseState, tutorialHint: 'new', priceData: { kind: 'demo', loadedAt: undefined as unknown as string, reloading: false } };
  mockProducts = [{ ...item('demo', 1, 2), prices: [{ storeId: 'lidl', price: 1, regularPrice: 2, source: 'Prospekt', observedAt: '2026-10-02', demo: true }] }];
  await renderStart();
  expect(screen.getAllByText('Demo-Daten: Beispielpreise, keine Marktpreise.')).toHaveLength(1);
  expect(screen.queryByText(/Demo-Daten zum Testen des Designs/)).not.toBeOnTheScreen();
  expect(screen.queryByText('Kurze Einführung')).not.toBeOnTheScreen();
});

test('with fresh live data the short tutorial is the one card', async () => {
  mockState = { ...baseState, tutorialHint: 'new' };
  await renderStart();
  expect(screen.getByText('Kurze Einführung')).toBeOnTheScreen();
  expect(screen.queryByText(/Demo-Daten/)).not.toBeOnTheScreen();
});

describe('Startseite UX v3 (docs/UX_V3_EINFACH.md)', () => {
  const ids = (title: string) => (rowData(title) as { product: Product }[]).map(({ product }) => product.id);
  const list = (id: string, name: string, productIds: string[]) => ({
    id, name, emoji: '🧺', lines: productIds.map((productId) => ({ productId, quantity: 1 })), checked: [], createdAt: '2026-12-01',
  });

  test('empty basket: one line with one button to the search', async () => {
    await renderStart();
    expect(screen.getByText('Lege deinen ersten Korb an')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Artikel suchen' }));
    expect(router.navigate).toHaveBeenCalledWith('/suche');
    expect(screen.queryByRole('button', { name: 'Einkaufen' })).not.toBeOnTheScreen();
  });

  test('basket with articles: count, cheapest market with total and the main button „Einkaufen“', async () => {
    const lines = [{ productId: 'plain', quantity: 2 }, { productId: 'deal1', quantity: 1 }];
    mockState = { ...baseState, cart: lines, lists: [{ ...baseState.lists[0], lines }] };
    mockPlan = planForList(lines, mockProducts, ['lidl', 'aldi', 'rewe']);
    await renderStart();
    expect(screen.getByText('2 Artikel')).toBeOnTheScreen();
    expect(screen.getByText('Am günstigsten bei Lidl')).toBeOnTheScreen();
    expect(screen.getByText('2,10 €')).toBeOnTheScreen();
    expect(screen.queryByText('Lege deinen ersten Korb an')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Einkaufen' }));
    expect(router.push).toHaveBeenCalledWith('/einkaufsmodus');
    await fireEvent.press(screen.getByRole('button', { name: /^Dein Korb, 2 Artikel/ }));
    expect(router.navigate).toHaveBeenCalledWith('/warenkorb');
  });

  test('at most two saved baskets with their cheapest market; a tap makes it the current basket', async () => {
    mockState = { ...baseState, lists: [
      baseState.lists[0], list('woche', 'Wochen-Korb', ['plain', 'deal0']), list('leer', 'Leerer Korb', []),
      list('montag', 'Montags-Korb', ['deal2']), list('dritter', 'Dritter Korb', ['deal3']),
    ] };
    const navigate = jest.fn();
    const scopedRouter = jest.mocked(useRouter);
    scopedRouter.mockReturnValue({ ...router, navigate });
    const globalNavigate = jest.mocked(router.navigate).mockClear().mockImplementation(() => {
      throw new Error('The imperative router is unavailable before the first render has finished.');
    });
    try {
      await renderStart();
      expect(screen.getByText('Wochen-Korb')).toBeOnTheScreen();
      expect(screen.getByText('Am günstigsten bei Lidl · 1,50 €')).toBeOnTheScreen();
      expect(screen.getByText('Montags-Korb')).toBeOnTheScreen();
      expect(screen.queryByText('Leerer Korb')).not.toBeOnTheScreen();
      expect(screen.queryByText('Dritter Korb')).not.toBeOnTheScreen();
      // Mit gespeicherten Körben keine Zeile „Lege deinen ersten Korb an“.
      expect(screen.queryByText('Lege deinen ersten Korb an')).not.toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: /^Wochen-Korb/ }));
      expect(mockState.setActiveList).toHaveBeenCalledWith('woche');
      expect(navigate).toHaveBeenCalledWith('/warenkorb');
      expect(globalNavigate).not.toHaveBeenCalled();
    } finally {
      globalNavigate.mockReset();
      scopedRouter.mockReturnValue(router);
    }
  });

  test('„Oft gekauft“: most bought first, then favourites and recently viewed, nothing twice; tracked products can have a placeholder', async () => {
    mockProducts = [...mockProducts, item('ohne-bild', 1, undefined, '2026-12-08', 'vorrat', '')];
    mockState = { ...baseState, favorites: ['deal5', 'deal1', 'ohne-bild'] };
    await act(async () => {
      noteBought('deal1', 1);
      noteBought('plain');
      noteBought('plain');
      noteBought('ohne-bild', 2);
      rememberViewedProduct(item('deal7', 1.7, 3));
    });
    await renderStart();
    expect(ids('Oft gekauft')).toEqual(['plain', 'ohne-bild', 'deal1', 'deal5', 'deal7']);
  });

  test('active and saved baskets show the same coverage for a partial market total', async () => {
    const saved = list('woche', 'Wochen-Korb', ['plain', 'unpriced']);
    saved.lines[0].quantity = 2;
    mockState = { ...baseState, cart: saved.lines, lists: [{ ...saved, id: 'main' }, saved] };
    mockPlan = planForList(saved.lines, mockProducts, ['lidl', 'aldi', 'rewe']);
    await renderStart();
    expect(screen.getByText('Die meisten Artikel bei Lidl')).toBeOnTheScreen();
    expect(screen.getAllByText('Teilsumme (1 von 2 Artikeln)')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /^Wochen-Korb, Die meisten Artikel bei Lidl,? · 1,00 €.*Teilsumme/ })).toBeOnTheScreen();
    expect(screen.queryByText(/bei bei/)).not.toBeOnTheScreen();
  });

  test('four tracked products without packshots reappear on Start and can be added from the row', async () => {
    mockProducts = Array.from({ length: 4 }, (_, index) => item(`korb${index}`, 1, undefined, '2026-12-08', 'vorrat', ''));
    await act(async () => mockProducts.forEach(({ id }, index) => noteBought(id, index)));
    await renderStart();
    expect(ids('Oft gekauft')).toEqual(['korb3', 'korb2', 'korb1', 'korb0']);
    await fireEvent.press(screen.getByRole('button', { name: 'TEST Artikel korb3 in den Korb legen' }));
    expect(mockState.addToCart).toHaveBeenCalledWith('korb3');
  });

  test('tracked basics use observed basket prices when available', async () => {
    const known = item('milk_15', 0.9, undefined, '2026-12-08', 'molkerei-eier', '');
    mockProducts = [{ ...known, prices: [{ ...known.prices[0], demo: true }] }];
    mockListPrices = [{ ...known, prices: [{ ...known.prices[0], price: 1.23 }] }];
    await act(async () => noteBought(known.id));
    await renderStart();
    expect((rowData('Oft gekauft') as { product: Product }[])[0].product.prices).toEqual(mockListPrices[0].prices);
  });

  const offerProducts = () => [
    item('neu', 1, 1.1, '2026-12-09'), item('rabatt', 1, 4, '2026-12-01'),
    item('kaese', 1, 1.2, '2026-12-02', 'molkerei-eier'), item('milch', 0.9, undefined, '2026-12-08', 'molkerei-eier'),
  ];

  test('without history: the offers of the week, newest first, big discounts in the same row', async () => {
    mockProducts = offerProducts();
    await renderStart();
    expect(ids('Angebote in deiner Nähe')).toEqual(['neu', 'kaese', 'rabatt']);
  });

  test('„Angebote für dich“: categories the user buys come first', async () => {
    mockProducts = offerProducts();
    await act(async () => noteBought('milch'));
    await renderStart();
    expect(ids('Angebote für dich')).toEqual(['kaese', 'neu', 'rabatt']);
    expect(screen.queryByText('Angebote in deiner Nähe')).not.toBeOnTheScreen();
  });

  test('only cards with an image; a card whose image fails to load disappears', async () => {
    mockProducts = [item('a', 1, 2), item('b', 1, 2), item('ohne', 1, 3, '2026-12-09', 'vorrat', '')];
    await renderStart();
    expect(ids('Angebote in deiner Nähe')).toEqual(['a', 'b']);
    const row = screen.getByTestId('home-row-Angebote in deiner Nähe');
    const images = screen.getAllByTestId('start-image', { includeHiddenElements: true }).filter((image) => {
      let node: typeof image | null = image;
      while (node && node !== row) node = node.parent;
      return node === row;
    });
    await act(async () => { images[0].props.onError(); });
    expect(ids('Angebote in deiner Nähe')).toHaveLength(1);
  });

  test('the footer links to the data sources', async () => {
    mockState = { ...baseState, storesFromOsm: false };
    await renderStart('Günstige Basics');
    expect(screen.getByText(FOOTER)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Datenquellen und Lizenzen' }));
    expect(router.push).toHaveBeenCalledWith('/einstellungen/datenquellen');
  });
});
