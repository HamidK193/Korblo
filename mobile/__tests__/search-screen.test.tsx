import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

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
  mockState.addToCart.mockClear();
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

test('a failed first request keeps the term and retries it without a false empty state', async () => {
  loadPage.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ items: [], next: undefined });
  await render(<SearchScreen />);
  const term = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(term, 'Unbekannter Begriff');
  expect(screen.queryByText('Keine Treffer')).toBeNull();

  await screen.findByText('Suche gerade nicht verfügbar');
  expect(screen.queryByText('0 Treffer')).toBeNull();
  expect(term).toHaveProp('value', 'Unbekannter Begriff');
  await fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
  expect(await screen.findByText(NO_HITS_TEXT)).toBeOnTheScreen();
  expect(loadPage).toHaveBeenNthCalledWith(2, 'Unbekannter Begriff', undefined, undefined, expect.anything(), { onlyPriced: true });
  expect(loadPage).toHaveBeenLastCalledWith('Unbekannter Begriff', undefined, undefined, expect.anything(), { onlyPriced: false });

  await fireEvent.press(screen.getByRole('button', { name: 'Bio' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
  expect(term).toHaveProp('value', 'Unbekannter Begriff');
  expect(screen.getByRole('button', { name: 'Bio' })).toBeOnTheScreen();
});

const catalogItem = (id: string, name: string, hasPrice = false) => ({
  id, name, brand: '', categoryId: 'drogerie-haushalt', packageSize: '10 Stück', unitAmount: 10, unit: 'Stk' as const,
  imageUrl: '', prices: [], history: [], hasPrice,
});

test('with price hits the full catalogue is still visible as an action', async () => {
  const withPrice = catalogItem('a', 'Zahnpasta Sensitiv', true);
  const withoutPrice = catalogItem('b', 'Zahnpasta Minze');
  loadPage.mockImplementation(async (_term, _category, _cursor, _signal, options) => ({
    items: options?.onlyPriced ? [withPrice] : [withPrice, withoutPrice],
  }));
  await render(<SearchScreen />);
  const search = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(search, 'Zahnpasta');
  expect(await screen.findByText('Zahnpasta Sensitiv')).toBeOnTheScreen();
  expect(screen.queryByText('Zahnpasta Minze')).toBeNull();
  expect(loadPage).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Im Artikelkatalog suchen' }));
  expect(await screen.findByText('Zahnpasta Minze')).toBeOnTheScreen();
  expect(search).toHaveProp('value', 'Zahnpasta');
  expect(loadPage).toHaveBeenLastCalledWith('Zahnpasta', undefined, undefined, expect.anything(), { onlyPriced: false });
});

test('an empty price search shows a real household article and adds its ID to the basket', async () => {
  const toiletPaper = catalogItem('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Toilettenpapier Recycling');
  const tissues = catalogItem('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Papiertaschentücher');
  loadPage.mockImplementation(async (term, _category, _cursor, _signal, options) => ({
    items: options?.onlyPriced ? [] : [term === 'Klopapier' ? toiletPaper : tissues],
  }));
  await render(<SearchScreen />);
  const search = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(search, 'Klopapier');
  expect(await screen.findByText('Toilettenpapier Recycling')).toBeOnTheScreen();
  expect(screen.getByText('Noch kein Preis')).toBeOnTheScreen();
  expect(search).toHaveProp('value', 'Klopapier');
  expect(loadPage).toHaveBeenNthCalledWith(1, 'Klopapier', undefined, undefined, expect.anything(), { onlyPriced: true });
  expect(loadPage).toHaveBeenNthCalledWith(2, 'Klopapier', undefined, undefined, expect.anything(), { onlyPriced: false });
  await fireEvent.press(screen.getByRole('button', { name: 'Toilettenpapier Recycling in den Korb legen' }));
  expect(mockState.addToCart).toHaveBeenLastCalledWith(toiletPaper.id);

  await fireEvent.press(screen.getByRole('button', { name: 'Nur Artikel mit Preis' }));
  await screen.findByRole('button', { name: 'Im Artikelkatalog suchen' });
  expect(screen.queryByText('Toilettenpapier Recycling')).toBeNull();
  expect(loadPage).toHaveBeenCalledTimes(3);
  expect(loadPage).toHaveBeenLastCalledWith('Klopapier', undefined, undefined, expect.anything(), { onlyPriced: true });

  await fireEvent.changeText(search, 'Taschentücher');
  expect(await screen.findByText('Papiertaschentücher')).toBeOnTheScreen();
  expect(loadPage).toHaveBeenLastCalledWith('Taschentücher', undefined, undefined, expect.anything(), { onlyPriced: false });
});

test('an explicit offer filter and a typed barcode still request prices only', async () => {
  loadPage.mockResolvedValue({ items: [] });
  await render(<SearchScreen />);
  const search = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(search, 'Klopapier');
  await fireEvent.press(screen.getByRole('button', { name: 'Angebote' }));
  await settle();
  expect(loadPage).toHaveBeenCalledTimes(1);
  expect(loadPage).toHaveBeenLastCalledWith('Klopapier', undefined, undefined, expect.anything(), { onlyPriced: true });
  expect(screen.queryByRole('button', { name: 'Im Artikelkatalog suchen' })).toBeNull();

  await fireEvent.changeText(search, '4006381333931');
  await fireEvent.press(screen.getByRole('button', { name: 'Angebote entfernen' }));
  await settle();
  expect(loadPage).toHaveBeenCalledTimes(2);
  expect(loadPage).toHaveBeenLastCalledWith('4006381333931', undefined, undefined, expect.anything(), { onlyPriced: true });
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
  expect(screen.getByText('Suchvorschläge')).toBeOnTheScreen();
  for (const [, , label] of types.slice(0, 3)) {
    expect(screen.getByRole('button', { name: `${label} suchen` })).toBeOnTheScreen();
  }
  expect(screen.queryByRole('button', { name: `${types[3][2]} suchen` })).toBeNull();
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
  expect(screen.queryByText('Suchvorschläge')).toBeNull();
});


function chocolateResult(name: string, searchKind?: string, isOffer = true) {
  return {
    ...kindResult(name, searchKind), categoryId: 'vorrat',
    prices: [{ storeId: 'lidl' as const, price: 2, isOffer, source: 'Open Prices', observedAt: '2026-12-17', demo: false }],
  };
}

test('a broad category search suggests visible kinds and keeps the filters when refining at 360 dp', async () => {
  const size = Dimensions.get.bind(Dimensions);
  const dimensions = jest.spyOn(Dimensions, 'get').mockImplementation((name) => ({ ...size(name), width: 360, fontScale: 1.3 }));
  try {
    loadPage.mockResolvedValue({ items: [
      chocolateResult('Alpenmilch', 'chocolate_tablet'),
      chocolateResult('Kugeln', 'chocolate_praline'),
      chocolateResult('Nusswaffel', 'chocolate_bar', false),
    ] });
    await render(<SearchScreen />);
    await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Schokolade & Riegel');
    await screen.findByText('Suchvorschläge');
    expect(screen.getByText('400 g · Tafelschokolade')).toBeOnTheScreen();
    expect(screen.getByText('400 g · Pralinen')).toBeOnTheScreen();
    expect(screen.getByText('400 g · Schokoriegel')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Schokoriegel suchen' }).parent).toHaveStyle({ flexWrap: 'wrap' });

    await fireEvent.press(screen.getByRole('button', { name: 'Angebote' }));
    expect(screen.queryByRole('button', { name: 'Schokoriegel suchen' })).toBeNull();
    expect(loadPage).toHaveBeenCalledTimes(1);
    loadPage.mockResolvedValue({ items: [
      chocolateResult('Trüffelmischung', 'chocolate_praline'),
      chocolateResult('Nougatkugeln', 'chocolate_praline', false),
    ] });

    await fireEvent.press(screen.getByRole('button', { name: 'Pralinen suchen' }));
    expect(screen.getByLabelText('Produkt oder Marke suchen').props.value).toBe('Pralinen');
    expect(screen.getByRole('button', { name: 'Angebote entfernen' })).toBeOnTheScreen();
    expect(await screen.findByText('Testmarke Trüffelmischung')).toBeOnTheScreen();
    expect(screen.queryByText('Testmarke Nougatkugeln')).toBeNull();
    expect(screen.queryByText('Suchvorschläge')).toBeNull();
    expect(loadPage).toHaveBeenCalledTimes(2);
  } finally {
    dimensions.mockRestore();
  }
});

test('a shown supplement can refine Katzenfutter to Katzen-Ergänzungsfutter', async () => {
  loadPage.mockResolvedValue({ items: [
    kindResult('Vitaminpaste', 'cat_supplement'), kindResult('Bergquelle', 'water_still'),
  ] });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Katzenfutter');
  const suggestion = await screen.findByRole('button', { name: 'Ergänzungsfutter suchen' });
  expect(screen.queryByRole('button', { name: 'Still suchen' })).toBeNull();
  await fireEvent.press(suggestion);
  expect(screen.getByLabelText('Produkt oder Marke suchen').props.value).toBe('Katzen-Ergänzungsfutter');
  await waitFor(() => expect(loadPage).toHaveBeenCalledWith(
    'Katzen-Ergänzungsfutter', undefined, undefined, expect.anything(), { onlyPriced: true },
  ));
  expect(screen.queryByText('Suchvorschläge')).toBeNull();
});

test('suggestions are absent for an unknown kind or a brand query, and disappear after a catalog page error', async () => {
  loadPage.mockResolvedValue({ items: [chocolateResult('Nougat', 'unknown_kind')] });
  await render(<SearchScreen />);
  const input = screen.getByLabelText('Produkt oder Marke suchen');
  await fireEvent.changeText(input, 'Schokolade');
  await screen.findByText('Testmarke Nougat');
  expect(screen.queryByText('Suchvorschläge')).toBeNull();

  loadPage.mockResolvedValue({ items: [chocolateResult('Kakaowaffel', 'chocolate_bar')] });
  await fireEvent.changeText(input, 'Testmarke');
  await screen.findByText('Testmarke Kakaowaffel');
  expect(screen.queryByText('Suchvorschläge')).toBeNull();

  loadPage.mockResolvedValue({ items: [chocolateResult('Kakaokugeln', 'chocolate_praline')], next: { name: 'Kakaokugeln', articleId: 'k1' } });
  await fireEvent.changeText(input, 'Schokolade');
  expect(await screen.findByRole('button', { name: 'Pralinen suchen' })).toBeOnTheScreen();
  loadPage.mockRejectedValue(new Error('offline'));
  await fireEvent.press(screen.getByRole('button', { name: 'Mehr zeigen' }));
  expect(await screen.findByText('Weitere Artikel konnten nicht geladen werden.')).toBeOnTheScreen();
  expect(screen.queryByText('Suchvorschläge')).toBeNull();
});


test('a kind beyond the first six filtered hits does not appear in the suggestion row', async () => {
  const ordinary = Array.from({ length: 6 }, (_, index) => chocolateResult(`Alpenmilch ${index}`));
  loadPage.mockResolvedValue({ items: [...ordinary, chocolateResult('Trüffelmischung', 'chocolate_praline')] });
  await render(<SearchScreen />);
  await fireEvent.changeText(screen.getByLabelText('Produkt oder Marke suchen'), 'Schokolade');
  expect(await screen.findByRole('button', { name: 'Mehr zeigen (1)' })).toBeOnTheScreen();
  expect(screen.queryByText('Suchvorschläge')).toBeNull();
});
