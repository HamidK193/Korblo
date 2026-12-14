import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { Alert, AppState } from 'react-native';

import { applyColorScheme } from '@/constants/theme';
import type { Product } from '@/data/products';
import { isLargeFont } from '@/lib/font-scale';
import type { ListPlan } from '@/lib/list-plan';
import { markShoppingClosed, markShoppingDone, takePendingReview } from '@/lib/review-prompt';

// Große Systemschrift (1,3) wie auf dem Handy des Betreibers.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 411, height: 891, scale: 2.625, fontScale: 1.3 }),
}));

const product = (id: string, name: string): Product => ({
  id, name, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg', imageUrl: '', history: [], prices: [],
});
const observation = (price: number) => ({ storeId: 'rewe' as const, price, source: 'Open Prices', observedAt: '2026-12-08', demo: false });

const mockPlan: ListPlan = {
  mode: 'store',
  storeIds: ['rewe'],
  chosen: false,
  items: [
    { productId: 'a', quantity: 1, product: product('a', 'Spaghetti'), storeId: 'rewe', observation: observation(0.99), lineTotal: 0.99 },
    { productId: 'b', quantity: 1, product: product('b', 'Butter'), storeId: 'rewe', observation: observation(1.3), lineTotal: 1.3 },
    { productId: 'c', quantity: 1, product: product('c', 'Bananen') },
    { productId: 'd', quantity: 1, product: product('d', 'Kaffee') },
  ],
  total: 2.29,
  pricedCount: 2,
  missingProductIds: ['c', 'd'],
  complete: false,
  completeMarkets: [],
  partialMarkets: [],
  splitTip: { storeIds: ['lidl', 'rewe'], total: 1.9, assignments: {}, saving: 1.8 },
};
jest.mock('@/lib/use-basket', () => ({
  ...jest.requireActual('@/lib/use-basket'),
  useListPlan: () => ({ plan: mockPlan, products: mockPlan.items.map((item) => item.product), loading: false }),
}));

const stores: Record<string, { id: string; name: string; distanceKm: number }> = {
  rewe: { id: 'rewe', name: 'Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz', distanceKm: 1.2 },
  lidl: { id: 'lidl', name: 'Lidl', distanceKm: 0.8 },
};
const mockState = {
  favorites: [] as string[],
  cart: mockPlan.items.map((item) => ({ productId: item.productId, quantity: 1 })),
  checked: [] as string[],
  lists: [{ id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines: [], checked: [], createdAt: '2026-12-01' }],
  activeList: { id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines: [], checked: [], createdAt: '2026-12-01' },
  activeStoreIds: ['lidl', 'rewe'],
  nearby: null,
  planChoice: { kind: 'auto' },
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false },
  trips: [] as { id: string }[],
  getStore: (id: string) => stores[id],
  setPlanChoice: jest.fn(),
  toggleChecked: jest.fn(),
  clearChecked: jest.fn(),
  clearList: jest.fn(),
  addToCart: jest.fn(),
  toggleFavorite: jest.fn(),
  replaceListContent: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ households: [], syncStatus: {}, itemMeta: {}, memberName: () => undefined, session: null, limits: {}, isReadOnly: () => false }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => children,
  useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
}));

import ListScreen from '@/app/(tabs)/warenkorb';

afterEach(() => applyColorScheme('light'));

// Festlegung 13.12.2026 für alle Plattformen: „Korb leeren“ steht direkt über dem ersten Artikel neben der
// Anzahl, leert ohne Rückfrage und bietet danach etwa 5 Sekunden „Rückgängig“. Unten gibt es keinen Knopf mehr.
test('„Korb leeren“ sits above the articles next to „4 Artikel“, empties at once and offers „Rückgängig“ for 5 s', async () => {
  jest.useFakeTimers();
  const alert = jest.spyOn(Alert, 'alert');
  const saved = mockState.cart;
  mockState.clearList.mockImplementation(() => {
    mockState.cart = [];
  });
  try {
    await render(<ListScreen />);
    expect(screen.getAllByText('Korb leeren')).toHaveLength(1);
    const json = JSON.stringify(screen.toJSON());
    const at = json.indexOf('"Korb leeren"');
    expect(json.lastIndexOf('"4 Artikel"', at)).toBeGreaterThan(-1);
    expect(at).toBeLessThan(json.indexOf('Artikel hinzufügen'));
    expect(at).toBeLessThan(json.indexOf('Summen sind Schätzungen'));

    await fireEvent.press(screen.getByRole('button', { name: 'Korb leeren' }));
    expect(alert).not.toHaveBeenCalled();
    expect(mockState.clearList).toHaveBeenCalledWith('l1');
    expect(screen.getByText('„Wocheneinkauf“ geleert')).toBeOnTheScreen();

    await act(async () => jest.advanceTimersByTime(4900));
    await fireEvent.press(screen.getByRole('button', { name: 'Rückgängig: Artikel in „Wocheneinkauf“ wiederherstellen' }));
    expect(mockState.replaceListContent).toHaveBeenCalledWith('l1', [], []);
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

test('header: „Korb“ with „Korb teilen“, switch „Einkauf · Favoriten“, no heart button', async () => {
  await render(<ListScreen />);
  expect(screen.getByText('Korb')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Korb teilen' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Favoriten')).not.toBeOnTheScreen();

  const switcher = screen.getByLabelText('Ansicht im Korb');
  expect(switcher.props.accessibilityRole).toBe('tablist');
  expect(within(switcher).getByRole('tab', { name: 'Einkauf' })).toBeSelected();
  expect(within(switcher).getByRole('tab', { name: 'Favoriten' })).not.toBeSelected();

  await fireEvent.press(screen.getByRole('button', { name: 'Korb teilen' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/liste-teilen/[id]', params: { id: 'l1' } });
});

test.each(['light', 'dark'] as const)('plan card with font scale 1.3 (%s): full market name, total in its own row, link and tip', async (scheme) => {
  applyColorScheme(scheme);
  await render(<ListScreen />);

  const name = screen.getByText('Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz');
  expect(name.props.numberOfLines).toBe(2);
  const total = screen.getByTestId('plan-total');
  expect(within(total).getByText('2,29 €')).toBeOnTheScreen();
  expect(within(total).getByText('Teilsumme (2 von 4 Artikeln)')).toBeOnTheScreen();
  expect(within(total).queryByText('Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz')).not.toBeOnTheScreen();

  // Große Schrift (Rundgang 0.0.11, Karte füllte den Bildschirm): Knopf kurz „Einkaufen“, „Märkte vergleichen“ daneben.
  const start = screen.getByRole('button', { name: 'Einkaufen bei Rewe Markt Stuttgart-Bad Cannstatt Wilhelmsplatz' });
  expect(within(start).getByText('Einkaufen')).toBeOnTheScreen();
  expect(within(start.parent!.parent!).getByText('Märkte vergleichen ›')).toBeOnTheScreen();
  expect(screen.getByText('Märkte vergleichen ›')).toBeOnTheScreen();
  expect(screen.queryByText('Alle Märkte vergleichen ›')).not.toBeOnTheScreen();

  // Der Spar-Tipp steht in der Karte, vor den Artikeln.
  const order = JSON.stringify(screen.toJSON());
  expect(order.indexOf('Tipp: ')).toBeGreaterThan(order.indexOf('Märkte vergleichen ›'));
  expect(order.indexOf('Tipp: ')).toBeLessThan(order.indexOf('"Korb leeren"'));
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

test('the plan card puts the short button next to „Märkte vergleichen“ only from font scale 1,1 on', () => {
  expect(isLargeFont(1)).toBe(false);
  expect(isLargeFont(1.1)).toBe(false);
  expect(isLargeFont(1.3)).toBe(true);
});
