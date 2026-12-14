import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SearchScreen, { NO_HITS_TEXT } from '@/components/search-screen';
import { loadCatalogPage } from '@/lib/catalog';

let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
const mockState = {
  recentSearches: ['Haferflocken', 'Bananen'], addRecentSearch: jest.fn(), removeRecentSearch: jest.fn(),
  activeStoreIds: ['lidl', 'aldi', 'rewe'], nearby: null, storesFromOsm: false, branches: [], stores: [],
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false }, reloadPrices: jest.fn(), addToCart: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
// Server „eingerichtet“: nur so zeigt der Test, dass ohne Suchwort trotzdem nichts geladen wird.
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/catalog', () => ({ ...jest.requireActual('@/lib/catalog'), loadCatalogPage: jest.fn() }));
jest.mock('@/lib/basics', () => ({
  ...jest.requireActual('@/lib/basics'),
  loadBasicSummaries: async () => [],
  loadAllBasicOffers: async () => ({}),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));

const loadPage = loadCatalogPage as jest.MockedFunction<typeof loadCatalogPage>;
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 250)));

beforeEach(() => {
  mockParams = {};
  loadPage.mockReset();
});

test('without a search word: „Zuletzt gesucht“ and „Kategorien“, no chips and no catalog request', async () => {
  await render(<SearchScreen />);
  await settle();
  expect(screen.getByText('Zuletzt gesucht')).toBeOnTheScreen();
  expect(screen.getByText('Haferflocken')).toBeOnTheScreen();
  expect(screen.getByText('Kategorien')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Getränke' })).toBeOnTheScreen();
  expect(screen.queryByText('Milch')).toBeNull();
  expect(screen.queryByText('Nach Markt')).toBeNull();
  expect(screen.queryByText('Barcode scannen')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Kacheln' })).toBeNull();
  // Der Scanner sitzt als Symbol im Suchfeld.
  expect(screen.getByRole('button', { name: 'Barcode scannen' })).toBeOnTheScreen();
  expect(loadPage).not.toHaveBeenCalled();
});

test('with a search word the result bar appears and the catalog is asked', async () => {
  loadPage.mockResolvedValue({ items: [], next: undefined });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Butter');
  await settle();
  expect(screen.getByRole('button', { name: 'Kacheln' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Liste' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeOnTheScreen();
  expect(screen.queryByText('Zuletzt gesucht')).toBeNull();
  await waitFor(() => expect(loadPage).toHaveBeenCalledWith('Butter', undefined, undefined, expect.anything(), { onlyPriced: true }));
});

test('nurBasics=1 sets „Nur Basics“ as a removable chip without a catalog request', async () => {
  mockParams = { nurBasics: '1' };
  await render(<SearchScreen />);
  await settle();
  expect(screen.getByRole('button', { name: 'Nur Basics entfernen' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filter, 1 gesetzt' })).toBeOnTheScreen();
  expect(loadPage).not.toHaveBeenCalled();
});

test('a catalog error with hits only shows the small line at the end', async () => {
  loadPage.mockRejectedValue(new Error('offline'));
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Butter');
  await settle();
  expect(await screen.findByText('Weitere Artikel konnten nicht geladen werden.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeOnTheScreen();
  expect(screen.queryByText('Suche gerade nicht verfügbar')).toBeNull();
  expect(screen.getAllByText(/Butter/).length).toBeGreaterThan(0);
});

// Betreiberentscheidung 14.12.2026: Artikel ohne Preis stehen in keiner Trefferliste; der leere Zustand nennt
// den Weg über den Barcode zu „Preis melden“.
test('articles without a price are not listed, the empty state points to the scanner', async () => {
  const article = (id: string, name: string, hasPrice: boolean) => ({
    id, name, brand: '', categoryId: 'getraenke', packageSize: '1 l', unitAmount: 1, unit: 'l' as const,
    imageUrl: '', prices: [], history: [], hasPrice,
  });
  loadPage.mockResolvedValue({ items: [article('a', 'Zitronenlimo ohne Preis', false), article('b', 'Zitronenlimo mit Preis', true)] });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Zitronenlimo');
  await settle();
  expect(await screen.findByText('Zitronenlimo mit Preis')).toBeOnTheScreen();
  expect(screen.queryByText('Zitronenlimo ohne Preis')).toBeNull();
  expect(screen.getByText('1 Treffer')).toBeOnTheScreen();

  loadPage.mockResolvedValue({ items: [article('c', 'Holunderlimo ohne Preis', false)] });
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Holunderlimo');
  await settle();
  expect(await screen.findByText(NO_HITS_TEXT)).toBeOnTheScreen();
  expect(screen.queryByText('Holunderlimo ohne Preis')).toBeNull();
});
