import { act, render, screen } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import type { BasicOffer, BasicSummary } from '@/lib/basics';
import { clearRecentProducts, rememberViewedProduct } from '@/lib/recent-products';

// Synthetische Testdaten: Produkte mit Preisen in Lidl, Aldi und Rewe.
const item = (id: string, price: number, regularPrice?: number, observedAt = '2026-12-08'): Product => ({
  id, name: `Artikel ${id}`, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg',
  imageUrl: '', history: [],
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
};
let mockState = { ...baseState };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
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

import StartScreen from '@/app/(tabs)/index';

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
  expect(at('Günstig in deiner Nähe')).toBeLessThan(at('Zuletzt angesehen'));
  expect(at('Zuletzt angesehen')).toBeLessThan(at('Preise sind Beobachtungen mit Datum und können im Markt abweichen.'));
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

test('"in deiner Nähe" only with a location: without one the rows are "Aktuelle Angebote" and "Günstige Basics" (like the iPhone)', async () => {
  mockState = { ...baseState, storesFromOsm: false };
  await renderStart('Günstige Basics');
  expect(screen.getByText('Aktuelle Angebote')).toBeOnTheScreen();
  expect(screen.queryByText('Angebote in deiner Nähe')).not.toBeOnTheScreen();
  expect(screen.queryByText('Günstig in deiner Nähe')).not.toBeOnTheScreen();
  expect(rowData('Aktuelle Angebote')).toHaveLength(12);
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
