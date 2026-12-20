import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { Alert, AppState, StyleSheet } from 'react-native';

import { applyColorScheme } from '@/constants/theme';
import type { Product } from '@/data/products';
import type { PriceDataStatus } from '@/state/app-state';
import { planForList, type ListPlan } from '@/lib/list-plan';
import { markShoppingClosed, markShoppingDone, takePendingReview } from '@/lib/review-prompt';
import { clearShareHint, SHARE_HINT_KEY } from '@/lib/share-hint';
import { commitUndo, undoNow } from '@/lib/undo';

// Große Systemschrift (1,3) wie auf dem Handy des Betreibers.
const defaultWindow = { width: 411, height: 891, scale: 2.625, fontScale: 1.3 };
let mockWindow = defaultWindow;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const product = (id: string, name: string): Product => ({
  id, name, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg', imageUrl: '', history: [], prices: [],
});
const observation = (price: number) => ({ storeId: 'rewe' as const, price, source: 'Open Prices', observedAt: '2026-12-08', demo: false });

let mockPlan: ListPlan = {
  mode: 'store',
  choice: { kind: 'auto' },
  pricePerItem: false,
  storeIds: ['rewe'],
  chosen: false,
  items: [
    { productId: 'a', quantity: 1, product: product('a', 'Spaghetti'), storeId: 'rewe', observation: observation(0.99), lineTotal: 0.99 },
    { productId: 'b', quantity: 2, product: product('b', 'Butter'), storeId: 'rewe', observation: observation(0.65), lineTotal: 1.3 },
    { productId: 'c', quantity: 1, product: product('c', 'Bananen') },
    { productId: 'd', quantity: 1, product: product('d', 'Kaffee') },
  ],
  total: 2.29,
  pricedCount: 2,
  missingProductIds: ['c', 'd'],
  complete: false,
  completeMarkets: [],
  partialMarkets: [
    { storeId: 'rewe', total: 2.29, availableCount: 2, missingProductIds: ['c', 'd'], complete: false },
    { storeId: 'lidl', total: 1.5, availableCount: 1, missingProductIds: ['b', 'c', 'd'], complete: false },
    { storeId: 'aldi', total: 0.5, availableCount: 1, missingProductIds: ['a', 'b', 'c'], complete: false },
  ],
  splitTip: { storeIds: ['lidl', 'rewe'], total: 1.9, assignments: {}, saving: 1.8 },
};
jest.mock('@/lib/use-basket', () => ({
  ...jest.requireActual('@/lib/use-basket'),
  useListPlan: () => ({ plan: mockPlan, products: mockPlan.items.map((item) => item.product), loading: false }),
}));

const stores: Record<string, { id: string; name: string; distanceKm: number }> = {
  rewe: { id: 'rewe', name: 'Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz', distanceKm: 1.2 },
  lidl: { id: 'lidl', name: 'Lidl', distanceKm: 0.8 },
  aldi: { id: 'aldi', name: 'Aldi', distanceKm: 1.5 },
  netto: { id: 'netto', name: 'Netto', distanceKm: 0.7 },
  kaufland: { id: 'kaufland', name: 'Kaufland', distanceKm: 2 },
};
const lines = mockPlan.items.map((item) => ({ productId: item.productId, quantity: item.quantity }));
const livePrices: PriceDataStatus = { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false };
const mockState = {
  favorites: [] as string[],
  cart: lines,
  checked: [] as string[],
  lists: [{ id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines, checked: [], createdAt: '2026-12-01' }],
  activeList: {
    id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines, checked: [] as string[], createdAt: '2026-12-01',
    shared: undefined as undefined | { listId: string; householdId: string },
  },
  activeStoreIds: ['lidl', 'rewe'],
  nearby: null,
  planChoice: { kind: 'auto' },
  priceData: livePrices,
  reloadPrices: jest.fn(),
  trips: [] as { id: string }[],
  getStore: (id: string) => stores[id],
  setPlanChoice: jest.fn(),
  toggleChecked: jest.fn(),
  clearChecked: jest.fn(),
  clearList: jest.fn(),
  addToCart: jest.fn(),
  toggleFavorite: jest.fn(),
  replaceListContent: jest.fn(),
  setQuantity: jest.fn(),
};
let mockReadOnly = false;
type Member = { householdId: string; userId: string; displayName: string; role: 'admin' | 'mitglied' };
const mockFamily = {
  households: [] as { id: string; name: string; emoji: string; kind: string }[],
  members: [] as Member[],
  personalHouseholdId: undefined as string | undefined,
  session: null as null | { user: { id: string } },
  itemMeta: {} as Record<string, Record<string, { addedBy: string | null; checkedBy: string | null }>>,
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({
    syncStatus: {}, limits: {}, isReadOnly: () => mockReadOnly, ...mockFamily,
    memberName: (id: string) => mockFamily.members.find((member) => member.userId === id)?.displayName,
  }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), navigate: jest.fn() };
  return {
    router,
    useRouter: () => router,
    Link: ({ children }: { children: React.ReactNode }) => children,
    useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
  };
});

import ListScreen from '@/app/(tabs)/warenkorb';

afterEach(() => applyColorScheme('light'));

beforeEach(() => {
  mockWindow = defaultWindow;
  clearShareHint();
});

afterEach(() => {
  mockReadOnly = false;
  mockState.cart = lines;
  mockState.priceData = livePrices;
  mockState.reloadPrices.mockClear();
  mockState.activeList.name = 'Wocheneinkauf';
  mockState.activeList.shared = undefined;
  Object.assign(mockFamily, { households: [], members: [], personalHouseholdId: undefined, session: null, itemMeta: {} });
  mockState.checked = [];
  mockState.setQuantity.mockClear();
  mockState.setPlanChoice.mockClear();
  mockState.replaceListContent.mockClear();
  (router.push as jest.Mock).mockClear();
  commitUndo();
});

const openMenu = () => fireEvent.press(screen.getByRole('button', { name: 'Mehr zum Korb' }));

test('an anonymous empty basket offers search without sample suggestions', async () => {
  mockState.cart = [];
  await render(<ListScreen />);
  expect(screen.getByText('Suche ein Produkt und tippe auf „In den Korb“.')).toBeOnTheScreen();
  expect(screen.queryByText('Vorschläge')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Produkte suchen' }));
  expect(router.navigate).toHaveBeenCalledWith('/suche');
});

test('retry keeps the partial total, date and basket rows visible', async () => {
  mockState.priceData = { ...livePrices, kind: 'cached' };
  const rendered = await render(<ListScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Erneut laden' }));
  expect(mockState.reloadPrices).toHaveBeenCalledTimes(1);

  mockState.priceData = { ...mockState.priceData, reloading: true };
  await rendered.rerender(<ListScreen />);
  expect(screen.getByText('Teilsumme (2 von 4 Artikeln)')).toBeOnTheScreen();
  expect(within(screen.getByTestId('plan-total')).getByText('08.12.26')).toBeOnTheScreen();
  expect(screen.getByText('TEST Spaghetti')).toBeOnTheScreen();
});

test('a complete basket spells out the price coverage', async () => {
  const saved = mockPlan;
  const items = saved.items.filter((item) => item.observation);
  mockPlan = { ...saved, items, complete: true, missingProductIds: [] };
  try {
    await render(<ListScreen />);
    expect(screen.getByText('2 von 2 Artikeln mit Preis')).toBeOnTheScreen();
  } finally {
    mockPlan = saved;
  }
});

test('switches between a three-store cart and the honest single-store subtotal', async () => {
  const saved = mockPlan;
  const products = [
    { ...product('a', 'Franziskaner'), prices: [{ ...observation(13.99), storeId: 'kaufland' as const }] },
    { ...product('b', 'Bio-Äpfel'), prices: [observation(1.89)] },
    { ...product('c', 'Schokobrötchen'), prices: [{ ...observation(1.49), storeId: 'netto' as const }] },
  ];
  const cart = products.map(({ id }) => ({ productId: id, quantity: 1 }));
  const markets = ['netto', 'kaufland', 'rewe'] as const;
  const choose = (choice: ListPlan['choice']) => {
    mockPlan = planForList(cart, products, [...markets], choice)!;
  };
  try {
    choose({ kind: 'auto' });
    const view = await render(<ListScreen />);
    expect(screen.getByRole('tab', { name: 'Günstigster Preis je Artikel' })).toBeSelected();
    expect(within(screen.getByTestId('plan-total')).getByText('17,37 €')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Ein Laden' }));
    expect(mockState.setPlanChoice).toHaveBeenLastCalledWith({ kind: 'single' });
    choose({ kind: 'single' });
    await view.rerender(<ListScreen />);
    expect(screen.getByText('Kein Laden mit Preisen für alle Artikel')).toBeOnTheScreen();
    const total = within(screen.getByTestId('plan-total'));
    expect(total.getByText('1,49 €')).toBeOnTheScreen();
    expect(total.getByText('Teilsumme (1 von 3 Artikeln)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Günstigster Preis je Artikel' }));
    expect(mockState.setPlanChoice).toHaveBeenLastCalledWith({ kind: 'cheapest' });
  } finally {
    mockPlan = saved;
  }
});

// UX v3 (docs/UX_V3_EINFACH.md „Korb“): Überschrift „Korb“ mit „Teilen“ und dem Menü „…“, der Umschalter klein darunter.
test('the basket name is the title, with sharing, the menu and the compact view switch', async () => {
  await render(<ListScreen />);
  expect(within(screen.getByRole('button', { name: 'Korb wechseln: Wocheneinkauf' })).getByText(/Wocheneinkauf/)).toBeOnTheScreen();
  expect(screen.queryByText('Korb')).toBeNull();
  expect(screen.queryByText('Körbe verwalten')).toBeNull();
  const share = screen.getByRole('button', { name: 'Korb teilen' });
  expect(within(share).getByText('Teilen')).toBeOnTheScreen();
  const json = JSON.stringify(screen.toJSON());
  expect(json.indexOf('"Korb teilen"')).toBeLessThan(json.indexOf('"Mehr zum Korb"'));
  expect(screen.queryByLabelText('Favoriten')).not.toBeOnTheScreen();

  const switcher = screen.getByLabelText('Ansicht im Korb');
  expect(switcher.props.accessibilityRole).toBe('tablist');
  expect(within(switcher).getByRole('tab', { name: 'Einkauf' })).toBeSelected();
  expect(within(switcher).getByRole('tab', { name: 'Favoriten' })).not.toBeSelected();
});

// docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 1.
test('„Teilen“ in the header opens the sheet „Korb teilen“; the menu no longer has „Korb teilen“', async () => {
  await render(<ListScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Korb teilen' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/liste-teilen/[id]', params: { id: 'l1' } });
  await openMenu();
  expect(screen.getAllByRole('button', { name: 'Korb teilen' })).toHaveLength(1);
  expect(screen.getByRole('button', { name: /^Korb wechseln:/ })).toBeOnTheScreen();
});

test.each([
  { width: 390, fontScale: 1, direction: 'row' },
  { width: 320, fontScale: 1.3, direction: 'column' },
])('the title and actions remain accessible at $width dp and font scale $fontScale', async ({ width, fontScale, direction }) => {
  mockWindow = { ...defaultWindow, width, fontScale };
  mockState.cart = [];
  const basketName = 'Vorratskorb für die gemeinsame Ferienwoche';
  const groupName = 'Einkaufsgruppe für das Nachbarschaftsfest';
  mockState.activeList.name = basketName;
  mockState.activeList.shared = { listId: 's1', householdId: 'h1' };
  mockFamily.households = [{ id: 'h1', name: groupName, emoji: '🏠', kind: 'familie' }];
  await render(<ListScreen />);
  const header = screen.getByTestId('basket-header');
  expect(StyleSheet.flatten(header.props.style).flexDirection).toBe(direction);
  expect(within(header).getByRole('button', { name: 'Korb teilen' })).toBeOnTheScreen();
  expect(within(header).getByRole('button', { name: 'Mehr zum Korb' })).toBeOnTheScreen();
  expect(within(header).getByText(`${groupName} · Noch keine Artikel`)).toBeOnTheScreen();
  expect(screen.queryByText('Körbe verwalten')).toBeNull();
  await fireEvent.press(within(header).getByRole('button', { name: `Korb wechseln: ${basketName}, ${groupName}` }));
  expect(router.push).toHaveBeenCalledWith('/listen');
});

test.each([
  ['Bon scannen', '/kassenbon'],
  ['Läden wählen', '/marktvergleich'],
  ['Karte', '/einstellungen/standort'],
])('the menu „…“ leads to „%s“', async (label, target) => {
  await render(<ListScreen />);
  await openMenu();
  const entries = ['Bon scannen', 'Läden wählen', 'Karte', 'Korb leeren'];
  const json = JSON.stringify(screen.toJSON());
  const at = entries.map((entry) => json.indexOf(`"${entry}"`));
  expect(at.every((index, position) => index > -1 && (position === 0 || index > at[position - 1]))).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: label }));
  expect(router.push).toHaveBeenCalledWith(target);
});

// Festlegung 13.12.2026 für alle Plattformen: „Korb leeren“ leert ohne Rückfrage und bietet danach etwa 5 Sekunden
// „Rückgängig“. Seit UX v3 steht es im Menü „…“.
test('„Korb leeren“ in the menu empties at once and offers „Rückgängig“ for 5 s', async () => {
  jest.useFakeTimers();
  const alert = jest.spyOn(Alert, 'alert');
  const saved = mockState.cart;
  mockState.clearList.mockImplementation(() => {
    mockState.cart = [];
  });
  try {
    await render(<ListScreen />);
    expect(screen.queryByText('Korb leeren')).not.toBeOnTheScreen();
    await openMenu();
    expect(screen.queryByText(/Erledigte entfernen/)).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Korb leeren' }));
    expect(alert).not.toHaveBeenCalled();
    expect(mockState.clearList).toHaveBeenCalledWith('l1');
    expect(screen.getByText('„Wocheneinkauf“ geleert')).toBeOnTheScreen();

    await act(async () => jest.advanceTimersByTime(4900));
    await fireEvent.press(screen.getByRole('button', { name: 'Rückgängig: Artikel in „Wocheneinkauf“ wiederherstellen' }));
    expect(mockState.replaceListContent).toHaveBeenCalledWith('l1', lines, []);
  } finally {
    mockState.cart = saved;
    mockState.clearList.mockReset();
    alert.mockRestore();
    jest.useRealTimers();
  }
});

test('the undo bar disappears after 5 seconds', async () => {
  jest.useFakeTimers();
  const saved = mockState.cart;
  mockState.clearList.mockImplementation(() => {
    mockState.cart = [];
  });
  try {
    await render(<ListScreen />);
    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Korb leeren' }));
    expect(screen.getByText('„Wocheneinkauf“ geleert')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(5000));
    expect(screen.queryByText('„Wocheneinkauf“ geleert')).toBeNull();
  } finally {
    mockState.cart = saved;
    mockState.clearList.mockReset();
    jest.useRealTimers();
  }
});

test('„Erledigte entfernen“ is in the menu only when something is checked off', async () => {
  mockState.checked = ['a'];
  await render(<ListScreen />);
  await openMenu();
  await fireEvent.press(screen.getByRole('button', { name: 'Erledigte entfernen (1)' }));
  expect(mockState.clearChecked).toHaveBeenCalled();
});

test.each(['light', 'dark'] as const)('result card with font scale 1.3 (%s): market and total, two alternatives, one main button „Einkaufen“', async (scheme) => {
  applyColorScheme(scheme);
  await render(<ListScreen />);

  const name = screen.getByText('Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz');
  expect(name.props.numberOfLines).toBe(2);
  const total = screen.getByTestId('plan-total');
  expect(within(total).getByText('2,29 €')).toBeOnTheScreen();
  expect(within(total).getByText('Teilsumme (2 von 4 Artikeln)')).toBeOnTheScreen();

  // Zwei Alternativen: zuerst der Spar-Tipp, dann der nächste Markt; Aldi (dritte) und Rewe (der Plan) nicht.
  const split = screen.getByRole('button', { name: 'Lidl + Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz, spart 1,80 €, ca. 1,90 €' });
  const lidl = screen.getByRole('button', { name: 'Lidl, 3 Artikel fehlen, ca. 1,50 €' });
  expect(screen.queryByRole('button', { name: /^Aldi/ })).not.toBeOnTheScreen();
  await fireEvent.press(split);
  expect(mockState.setPlanChoice).toHaveBeenCalledWith({ kind: 'split' });
  await fireEvent.press(lidl);
  expect(mockState.setPlanChoice).toHaveBeenCalledWith({ kind: 'store', storeId: 'lidl' });
  expect(screen.queryByText(/Tipp: /)).not.toBeOnTheScreen();
  expect(screen.queryByText(/Märkte vergleichen/)).not.toBeOnTheScreen();

  const start = screen.getByRole('button', { name: 'Einkaufen bei Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz' });
  expect(within(start).getByText('Einkaufen')).toBeOnTheScreen();
  await fireEvent.press(start);
  expect(router.push).toHaveBeenCalledWith('/einkaufsmodus');

  // Die Karte steht vor den Artikeln.
  const order = JSON.stringify(screen.toJSON());
  expect(order.indexOf('"Einkaufen"')).toBeLessThan(order.indexOf('Spaghetti'));
});

test('plain rows: image, name, quantity with − and +, price; no checkbox; „−“ at 1 removes with „Rückgängig“', async () => {
  await render(<ListScreen />);
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

  await fireEvent.press(screen.getByRole('button', { name: 'TEST Butter: eine weniger' }));
  expect(mockState.setQuantity).toHaveBeenCalledWith('b', 1);
  await fireEvent.press(screen.getByRole('button', { name: 'TEST Spaghetti: eine mehr' }));
  expect(mockState.setQuantity).toHaveBeenCalledWith('a', 2);
  expect(screen.queryByRole('button', { name: 'TEST Spaghetti: eine weniger' })).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'TEST Spaghetti entfernen' }));
  expect(mockState.setQuantity).toHaveBeenCalledWith('a', 0);
  await act(async () => undoNow());
  expect(mockState.replaceListContent).toHaveBeenCalledWith('l1', lines, []);
});

test('swiping is also an accessibility action „Entfernen“ on the row', async () => {
  await render(<ListScreen />);
  const row = screen.getByRole('button', { name: /^2 × TEST Butter/ });
  expect(row.props.accessibilityActions).toEqual([{ name: 'remove', label: 'Entfernen' }]);
  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
  expect(mockState.setQuantity).toHaveBeenCalledWith('b', 0);
});

test('a read-only list: no − and +, no removing, no „Korb leeren“, no „Artikel hinzufügen“', async () => {
  mockReadOnly = true;
  await render(<ListScreen />);
  expect(screen.queryByRole('button', { name: /eine mehr$/ })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^2 × TEST Butter/ }).props.accessibilityActions).toBeUndefined();
  expect(screen.queryByText('Artikel hinzufügen')).not.toBeOnTheScreen();
  await openMenu();
  expect(screen.queryByText('Korb leeren')).not.toBeOnTheScreen();
});

// docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 3 und 4.
describe('Gemeinsam einkaufen im Korb', () => {
  const HINT = 'Zusammen einkaufen?';
  const shareWithGroup = () => {
    mockState.activeList.shared = { listId: 's1', householdId: 'h1' };
    Object.assign(mockFamily, {
      personalHouseholdId: 'p1',
      session: { user: { id: 'me' } },
      households: [{ id: 'h1', name: 'WG Gartenstraße', emoji: '🛋️', kind: 'wg' }],
      members: [
        { householdId: 'h1', userId: 'me', displayName: 'Ich', role: 'admin' },
        { householdId: 'h1', userId: 'u2', displayName: 'Anna', role: 'mitglied' },
        { householdId: 'h1', userId: 'u3', displayName: 'Ben Meier', role: 'mitglied' },
        { householdId: 'h1', userId: 'u4', displayName: 'cem', role: 'mitglied' },
      ],
      itemMeta: { s1: { a: { addedBy: 'u2', checkedBy: null }, b: { addedBy: 'me', checkedBy: null } } },
    });
  };

  test.each(['light', 'dark'] as const)('a hint card from 3 articles, below the result card and above the articles (%s)', async (scheme) => {
    applyColorScheme(scheme);
    await render(<ListScreen />);
    expect(screen.getByText(HINT)).toBeOnTheScreen();
    expect(screen.getByText('Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und Haken seht ihr beide sofort.')).toBeOnTheScreen();
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('"Einkaufen"')).toBeLessThan(json.indexOf(HINT));
    expect(json.indexOf(HINT)).toBeLessThan(json.indexOf('Spaghetti'));
    expect(json.indexOf('"Jemanden einladen"')).toBeLessThan(json.indexOf('"Schließen"'));

    await fireEvent.press(screen.getByRole('button', { name: 'Jemanden einladen' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/liste-teilen/[id]', params: { id: 'l1', start: 'gemeinsam' } });
  });

  test('„Schließen“ hides the card for good', async () => {
    const first = await render(<ListScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
    expect(await AsyncStorage.getItem(SHARE_HINT_KEY)).toBe('1');
    await first.unmount();
    await render(<ListScreen />);
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  test('no card below 3 articles', async () => {
    mockState.cart = lines.slice(0, 2);
    await render(<ListScreen />);
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
    mockState.cart = lines.slice(0, 3);
    await render(<ListScreen />);
    expect(screen.getByText(HINT)).toBeOnTheScreen();
  });

  test('a Korb only in the own account still gets the card', async () => {
    mockState.activeList.shared = { listId: 's1', householdId: 'p1' };
    Object.assign(mockFamily, { personalHouseholdId: 'p1', session: { user: { id: 'me' } } });
    await render(<ListScreen />);
    expect(screen.getByText(HINT)).toBeOnTheScreen();
    expect(screen.queryByText(/^Gemeinsam mit/)).not.toBeOnTheScreen();
  });

  test('a shared Korb: no card, „Gemeinsam mit Anna und 2 weiteren“ with initials, „von Anna“ at her article', async () => {
    shareWithGroup();
    await render(<ListScreen />);
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
    const together = screen.getByRole('button', { name: 'Gemeinsam mit Anna und 2 weiteren' });
    for (const initials of ['A', 'BM', 'C']) expect(within(together).getByText(initials)).toBeOnTheScreen();
    expect(within(together).queryByText('I')).not.toBeOnTheScreen();
    await fireEvent.press(together);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: 'h1' } });

    expect(screen.getByText(/von Anna$/)).toBeOnTheScreen();
    expect(screen.queryByText(/von Ich/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^1 × TEST Spaghetti.*von Anna/ })).toBeOnTheScreen();
  });

  test('a shared Korb with one other person: „Gemeinsam mit Anna“; before anyone joined: the group', async () => {
    shareWithGroup();
    mockFamily.members = mockFamily.members.slice(0, 2);
    const view = await render(<ListScreen />);
    expect(screen.getByRole('button', { name: 'Gemeinsam mit Anna' })).toBeOnTheScreen();
    mockFamily.members = mockFamily.members.slice(0, 1);
    await view.rerender(<ListScreen />);
    expect(screen.getByRole('button', { name: 'Gemeinsam mit 🛋️ WG Gartenstraße' })).toBeOnTheScreen();
  });
});

describe('Bitte um Bewertung nach dem Einkauf (Regel wie auf dem iPhone)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    takePendingReview();
    (StoreReview.requestReview as jest.Mock).mockClear();
    // Im Jest-Mock ist der App-Zustand eine Funktion; hier läuft die App im Vordergrund.
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    mockState.trips = [];
    mockState.priceData = { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false };
  });
  const finishTrip = () => {
    markShoppingDone();
    markShoppingClosed();
  };

  test('second purchase: about one second after the Korb is back, the system request', async () => {
    mockState.trips = [{ id: 't1' }, { id: 't2' }];
    finishTrip();
    await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(500); });
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
    await act(async () => { await jest.advanceTimersByTimeAsync(700); });
    expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
  });

  test('first purchase, demo prices or no finished purchase: no request', async () => {
    mockState.trips = [{ id: 't1' }];
    finishTrip();
    const first = await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    await first.unmount();

    mockState.trips = [{ id: 't1' }, { id: 't2' }];
    mockState.priceData = { kind: 'demo' } as typeof mockState.priceData;
    finishTrip();
    const demo = await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    await demo.unmount();

    mockState.priceData = { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false };
    await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });

  test('app in the background: no request', async () => {
    mockState.trips = [{ id: 't1' }, { id: 't2' }];
    finishTrip();
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true, writable: true });
    await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });

  test('leaving the Korb within the second: no request', async () => {
    mockState.trips = [{ id: 't1' }, { id: 't2' }];
    finishTrip();
    const view = await render(<ListScreen />);
    await act(async () => { await jest.advanceTimersByTimeAsync(500); });
    await view.unmount();
    await act(async () => { await jest.advanceTimersByTimeAsync(6000); });
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });
});
