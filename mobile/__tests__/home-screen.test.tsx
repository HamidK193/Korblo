import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import type { BasicOffer, BasicSummary } from '@/lib/basics';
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
};
let mockState = { ...baseState };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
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
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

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

import { router } from 'expo-router';

import StartScreen from '@/app/(tabs)/index';

const FOOTER = 'Preise sind Beobachtungen mit Datum. Quellen: Open Prices, Händlerprospekte, Meldungen, OpenStreetMap, Open Food Facts.';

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
  mockProducts = [
    ...Array.from({ length: 15 }, (_, index) => item(`deal${index}`, 1 + index / 10, 3)),
    item('plain', 0.5),
  ];
  await act(async () => clearRecentProducts());
});

test('no headline, no basket card, no market chips; rows in the order of the concept', async () => {
  await act(async () => rememberViewedProduct(item('plain', 0.5)));
  await renderStart();

  expect(screen.queryByText(/Was kommt heute/)).not.toBeOnTheScreen();
  expect(screen.queryByText(/Einkaufen bei/)).not.toBeOnTheScreen();
  expect(screen.queryByText('Dein Korb ist leer')).not.toBeOnTheScreen();
  expect(screen.queryByHintText('Zeigt die Preise dieses Markts')).not.toBeOnTheScreen();
  expect(screen.queryByText('In deiner Nähe')).not.toBeOnTheScreen();

  const order = texts();
  const at = (text: string) => order.indexOf(text);
  expect(at('Obst')).toBeGreaterThan(-1);
  expect(at('Obst')).toBeLessThan(at('Angebote in deiner Nähe'));
  expect(at('Angebote in deiner Nähe')).toBeLessThan(at('Günstig in deiner Nähe'));
  expect(at('Günstig in deiner Nähe')).toBeLessThan(at('Stark reduziert'));
  expect(at('Stark reduziert')).toBeLessThan(at('Hilf mit'));
  expect(at('Hilf mit')).toBeLessThan(at('Zuletzt angesehen'));
  expect(at('Zuletzt angesehen')).toBeLessThan(at(FOOTER));
  expect(screen.queryByText('Gerade beobachtet')).not.toBeOnTheScreen();
});

test('at most 12 cards per row', async () => {
  await renderStart();
  expect(rowData('Angebote in deiner Nähe')).toHaveLength(12);
  expect(rowData('Günstig in deiner Nähe')).toHaveLength(12);
});

test('"Zuletzt angesehen" is missing without viewed products', async () => {
  await renderStart();
  expect(screen.queryByText('Zuletzt angesehen')).not.toBeOnTheScreen();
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

test('"in deiner Nähe" only with a location: without one the rows are "Angebote" and "Günstige Basics" (like the website)', async () => {
  mockState = { ...baseState, storesFromOsm: false };
  await renderStart('Günstige Basics');
  expect(screen.getByText('Angebote')).toBeOnTheScreen();
  expect(screen.queryByText('Angebote in deiner Nähe')).not.toBeOnTheScreen();
  expect(screen.queryByText('Günstig in deiner Nähe')).not.toBeOnTheScreen();
  expect(rowData('Angebote')).toHaveLength(12);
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

describe('neue Startseite (docs/APP_ABGLEICH.md „Start“, wie die Website)', () => {
  const ids = (title: string) => (rowData(title) as { product: Product }[]).map(({ product }) => product.id);

  test('only cards with an image; with demo data all cards', async () => {
    mockProducts = [item('foto', 1, 2), item('ohne', 1, 3, '2026-12-09', 'vorrat', '')];
    await renderStart();
    expect(ids('Angebote in deiner Nähe')).toEqual(['foto']);
    expect(ids('Stark reduziert')).toEqual(['foto']);
  });

  test('a card whose image fails to load disappears; an emptied row disappears', async () => {
    mockProducts = [item('a', 1, 2), item('b', 1, 2)];
    await renderStart();
    expect(ids('Stark reduziert')).toEqual(['a', 'b']);
    const row = screen.getByTestId('home-row-Stark reduziert');
    const images = screen.getAllByTestId('start-image', { includeHiddenElements: true }).filter((image) => {
      let node: typeof image | null = image;
      while (node && node !== row) node = node.parent;
      return node === row;
    });
    await act(async () => { images[0].props.onError(); });
    expect(ids('Stark reduziert')).toHaveLength(1);
  });

  test('offers newest first; „Stark reduziert“ by discount with „Nach Rabatt laut Prospekt“', async () => {
    mockProducts = [item('alt-50', 1, 2, '2026-12-01'), item('neu-10', 0.9, 1, '2026-12-09'), item('mitte-25', 1.5, 2, '2026-12-05')];
    await renderStart();
    expect(ids('Angebote in deiner Nähe')).toEqual(['neu-10', 'mitte-25', 'alt-50']);
    expect(ids('Stark reduziert')).toEqual(['alt-50', 'mitte-25', 'neu-10']);
    expect(screen.getByText('Nach Rabatt laut Prospekt')).toBeOnTheScreen();
  });

  test('category rows in order, offers first, nothing twice, „Alle“ opens the category', async () => {
    const shelf = (id: string, categoryId: string, regular?: number, observedAt = '2026-12-08') => item(id, 1, regular, observedAt, categoryId);
    mockProducts = [
      ...Array.from({ length: 12 }, (_, index) => item(`deal${index}`, 1, 2, '2026-12-09')),
      shelf('apfel', 'obst-gemuese', undefined, '2026-12-09'), shelf('birne', 'obst-gemuese', 2, '2026-12-01'),
      shelf('milch', 'molkerei-eier'), shelf('wasser', 'getraenke'),
    ];
    await renderStart();
    // Die Kreise oben heißen auch „Molkerei“ und „Getränke“: die Reihen stehen jeweils weiter unten.
    const order = texts();
    expect(order.indexOf('Obst & Gemüse')).toBeLessThan(order.lastIndexOf('Molkerei'));
    expect(order.lastIndexOf('Molkerei')).toBeLessThan(order.lastIndexOf('Getränke'));
    expect(screen.queryByTestId('home-row-Fleisch & Wurst')).not.toBeOnTheScreen();
    // Erst Angebote der Kategorie, dann übrige Preise; die 12 neueren Angebote stehen schon oben.
    expect(ids('Obst & Gemüse')).toEqual(['birne', 'apfel']);
    for (const id of ids('Obst & Gemüse')) expect([...ids('Angebote in deiner Nähe'), ...ids('Stark reduziert')]).not.toContain(id);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Alle' }).at(-1)!);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/kategorie/[id]', params: { id: 'getraenke' } });
  });

  test('„Hilf mit“ opens the receipt scan; „Märkte in deiner Nähe“ only with a location and markets', async () => {
    mockState = { ...baseState, stores: [
      { id: 'lidl', name: 'Lidl', distanceKm: 0.8, branchCount: 2 }, { id: 'rewe', name: 'Rewe', distanceKm: 1.2, branchCount: 1 },
      { id: 'aldi', name: 'Aldi', distanceKm: 14, branchCount: 1 },
    ] };
    await renderStart();
    await fireEvent.press(screen.getByRole('button', { name: 'Kassenbon scannen' }));
    expect(router.push).toHaveBeenCalledWith('/kassenbon');
    expect(screen.getByText('2 Ketten im Umkreis von 10\u00a0km')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nächste Märkte: Lidl, Rewe')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Karte zeigen' }));
    expect(router.push).toHaveBeenCalledWith('/einstellungen/standort');
  });

  test('without a location no „Märkte in deiner Nähe“; the footer links to the data sources', async () => {
    mockState = { ...baseState, storesFromOsm: false, stores: [{ id: 'lidl', name: 'Lidl', distanceKm: 0.8, branchCount: 2 }] };
    await renderStart('Günstige Basics');
    expect(screen.getByText('Hilf mit')).toBeOnTheScreen();
    expect(screen.queryByText('Märkte in deiner Nähe')).not.toBeOnTheScreen();
    expect(screen.getByText(FOOTER)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Datenquellen und Lizenzen' }));
    expect(router.push).toHaveBeenCalledWith('/einstellungen/datenquellen');
  });

  test('„Deine Favoriten“ only when there are favorites, before „Zuletzt angesehen“', async () => {
    mockState = { ...baseState, favorites: ['plain'] };
    await act(async () => rememberViewedProduct(item('deal1', 1.1, 3)));
    await renderStart();
    expect(ids('Deine Favoriten')).toEqual(['plain']);
    const order = texts();
    expect(order.indexOf('Deine Favoriten')).toBeLessThan(order.indexOf('Zuletzt angesehen'));
  });
});
