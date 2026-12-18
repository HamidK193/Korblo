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
  recentSearches: ['Haferflocken', 'Bananen', 'Reis', 'Tee', 'Kaffee', 'Brot', 'Eier', 'Nudeln'], addRecentSearch: jest.fn(), removeRecentSearch: jest.fn(),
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

// UX v3 (docs/UX_V3_EINFACH.md „Suche“): ohne Eingabe höchstens fünf „Zuletzt gesucht“ und sechs Kategorie-Kacheln.
test('without a search word: five „Zuletzt gesucht“ and six category tiles, no chips and no catalog request', async () => {
  await render(<SearchScreen />);
  await settle();
  expect(screen.getByText('Zuletzt gesucht')).toBeOnTheScreen();
  expect(screen.getByText('Haferflocken')).toBeOnTheScreen();
  expect(screen.getByText('Kaffee')).toBeOnTheScreen();
  expect(screen.queryByText('Brot')).toBeNull();
  expect(screen.getAllByRole('button', { name: /aus „Zuletzt gesucht“ entfernen$/ })).toHaveLength(5);
  await fireEvent.press(screen.getByRole('button', { name: 'Tee aus „Zuletzt gesucht“ entfernen' }));
  expect(mockState.removeRecentSearch).toHaveBeenCalledWith('Tee');

  expect(screen.getByText('Kategorien')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Obst & Gemüse' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Getränke' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Alle Kategorien' }));
  expect(screen.getByRole('button', { name: 'Getränke' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Weniger Kategorien' }));
  expect(screen.queryByRole('button', { name: 'Getränke' })).toBeNull();
  expect(screen.queryByText('Milch')).toBeNull();
  expect(screen.queryByText('Nach Markt')).toBeNull();
  expect(screen.queryByText('Barcode scannen')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Kacheln' })).toBeNull();
  // Der Scanner sitzt als Symbol im Suchfeld.
  expect(screen.getByRole('button', { name: 'Barcode scannen' })).toBeOnTheScreen();
  expect(loadPage).not.toHaveBeenCalled();
});

test('with a search word: chip row under the field (Filter, Angebote, Bio, Eigenmarke, Basics), a list without switch, the catalog is asked', async () => {
  loadPage.mockResolvedValue({ items: [], next: undefined });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Butter');
  await settle();
  expect(screen.queryByRole('button', { name: 'Kacheln' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Liste' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeOnTheScreen();
  for (const label of ['Angebote', 'Bio', 'Eigenmarke', 'Basics']) expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Bio' }));
  expect(screen.getByRole('button', { name: 'Bio entfernen' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filter, 1 gesetzt' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Bio entfernen' }));
  expect(screen.getByRole('button', { name: 'Bio' })).toBeOnTheScreen();
  expect(screen.queryByText('Zuletzt gesucht')).toBeNull();
  await waitFor(() => expect(loadPage).toHaveBeenCalledWith('Butter', undefined, undefined, expect.anything(), { onlyPriced: true }));
});

test('nurBasics=1 sets „Basics“ as a removable chip without a catalog request', async () => {
  mockParams = { nurBasics: '1' };
  await render(<SearchScreen />);
  await settle();
  expect(screen.getByRole('button', { name: 'Basics entfernen' })).toBeOnTheScreen();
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

// UX v3: je Gruppe zuerst sechs Treffer, darunter „Mehr zeigen“; erst dann lädt der Server weitere Artikel.
test('six hits per group, then „Mehr zeigen (n)“; the next page loads only once the group is open', async () => {
  const article = (index: number) => ({
    id: `m${index}`, name: `Testmilch ${index}`, brand: '', categoryId: 'molkerei-eier', packageSize: '1 l', unitAmount: 1, unit: 'l' as const,
    imageUrl: '', history: [], hasPrice: true,
    prices: [{ storeId: 'lidl' as const, price: 1 + index / 100, source: 'Open Prices', observedAt: '2026-12-08', demo: false }],
  });
  loadPage.mockResolvedValue({ items: Array.from({ length: 9 }, (_, index) => article(index)), next: 'page-2' as never });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Testmilch');
  await settle();
  expect(await screen.findByText('Testmilch 0')).toBeOnTheScreen();
  expect(screen.getByText('Testmilch 5')).toBeOnTheScreen();
  expect(screen.queryByText('Testmilch 6')).toBeNull();
  expect(loadPage).toHaveBeenCalledTimes(1);

  loadPage.mockResolvedValue({ items: [article(20)], next: undefined });
  await fireEvent.press(screen.getByRole('button', { name: 'Mehr zeigen (3)' }));
  await settle();
  expect(screen.getByText('Testmilch 8')).toBeOnTheScreen();
  expect(loadPage).toHaveBeenCalledTimes(2);
});


test.each([
  ['Wasser', ['Sprudel', 'Medium', 'Stilles Mineralwasser', 'Tafelwasser', 'Quellwasser', 'Trinkwasser', 'Heilwasser'], 'Cola'],
  ['Katzenfutter', ['Feine Filets Nass', 'Knuspertaschen Trocken', 'Adult in Gelee', 'Kitten Trocken', 'Adult in Sauce', 'Paté', 'Senior Nass'], 'Hundefutter und Katzenstreu'],
])('preserves the first six server matches and type order for %s with working filters', async (query, names, excluded) => {
  const items = names.map((name, index) => ({
    id: `${query}-${index}`, name, brand: 'Testmarke', categoryId: 'getraenke', packageSize: '1 l', unitAmount: 1, unit: 'l' as const,
    imageUrl: '', history: [], hasPrice: true,
    prices: [{ storeId: 'lidl' as const, price: 2, isOffer: index === 1, source: 'Open Prices', observedAt: '2026-12-17', demo: false }],
  }));
  loadPage.mockResolvedValue({ items });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), query);
  await settle();
  const resultRows = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
  const hits = resultRows.filter((label) => /^Testmarke .+,/.test(label ?? '')).map((label) => label.split(',')[0]);
  expect(hits).toEqual(names.slice(0, 6).map((name) => `Testmarke ${name}`));
  expect(screen.queryByText(excluded)).toBeNull();
  expect(screen.getByRole('button', { name: 'Mehr zeigen (1)' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Angebote' }));
  expect(screen.getByText('1 Treffer')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: new RegExp(`^Testmarke ${names[1]},`) })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: new RegExp(`^Testmarke ${names[0]},`) })).toBeNull();
});

test('a successful empty catalog result replaces local word hits', async () => {
  loadPage.mockResolvedValue({ items: [] });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Butter');
  expect(await screen.findByText(NO_HITS_TEXT)).toBeOnTheScreen();
});


const kindResult = (name: string, searchKind?: string) => ({
  id: name, name, searchKind, gtin: '3057640186158', brand: 'Testmarke', categoryId: 'getraenke',
  packageSize: '400 g', unitAmount: 0.4, unit: 'kg' as const, imageUrl: '', history: [], hasPrice: true, prices: [],
});

test.each([
  ['Katzenfutter', [
    ['Feine Filets', 'cat_wet', 'Nassfutter'],
    ['Knusperstücke', 'cat_dry', 'Trockenfutter'],
    ['Knuspertaschen', 'cat_snack', 'Katzensnack'],
    ['Vitaminpaste', 'cat_supplement', 'Ergänzungsfutter'],
  ]],
  ['Wasser', [
    ['Quelle', 'water_still', 'Still'],
    ['Mineralwasser', 'water_medium', 'Medium'],
    ['Quellwasser', 'water_sparkling', 'Sprudel'],
    ['Limette', 'water_flavoured', 'Mit Geschmack'],
  ]],
] as const)('shows server-confirmed kinds of %s in the package line', async (query, types) => {
  loadPage.mockResolvedValue({ items: types.map(([name, kind]) => kindResult(name, kind)) });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), query);
  await screen.findByText(`400 g · ${types[0][2]}`);
  for (const [name, , label] of types) {
    expect(screen.getByText(`400 g · ${label}`)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: new RegExp(`^Testmarke ${name}, 400 g, ${label},`) })).toBeOnTheScreen();
  }
  expect(loadPage).toHaveBeenCalledTimes(1);
});

test('missing, unknown and duplicate kinds keep the package line, and exact GTIN uses its usual row', async () => {
  loadPage.mockResolvedValue({ items: [
    kindResult('Katzentrockenfutter', 'cat_dry'),
    kindResult('Feine Filets', 'future_kind'),
    kindResult('Gelee'),
  ] });
  await render(<SearchScreen />);
  const search = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(search, 'Katzenfutter');
  await screen.findByText('Testmarke Katzentrockenfutter');
  expect(screen.getAllByText('400 g')).toHaveLength(3);
  expect(screen.queryByText(/400 g ·/)).toBeNull();

  loadPage.mockResolvedValue({ items: [kindResult('Quelle', 'water_still')] });
  await fireEvent.changeText(search, '3057640186158');
  await screen.findByText('Testmarke Quelle');
  expect(screen.getByText('400 g')).toBeOnTheScreen();
  expect(screen.queryByText('400 g · Still')).toBeNull();
});
