import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { Alert, type AlertButton, StyleSheet } from 'react-native';

import type { Product } from '@/data/products';
import { LANGUAGE_STORAGE_KEY, LanguageProvider } from '@/i18n/language';
import { planForList, type ListPlan } from '@/lib/list-plan';
import { hasPendingReview, takePendingReview } from '@/lib/review-prompt';

const product = (id: string, name: string): Product => ({
  id, name, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg', imageUrl: '', history: [], prices: [],
});
const observation = (price: number) => ({ storeId: 'rewe' as const, price, source: 'Open Prices', observedAt: '2026-12-08', demo: false });

let mockPlan: ListPlan = {
  mode: 'store', choice: { kind: 'auto' }, pricePerItem: false, storeIds: ['rewe'], chosen: false, total: 2.29, pricedCount: 3, missingProductIds: [], complete: true,
  completeMarkets: [], partialMarkets: [],
  items: [
    { productId: 'a', quantity: 1, product: product('a', 'Spaghetti'), storeId: 'rewe', observation: observation(0.99), lineTotal: 0.99 },
    { productId: 'b', quantity: 1, product: product('b', 'Butter'), storeId: 'rewe', observation: observation(0.8), lineTotal: 0.8 },
    { productId: 'c', quantity: 1, product: product('c', 'Bananen'), storeId: 'rewe', observation: observation(0.5), lineTotal: 0.5 },
  ],
};
let mockLoading = false;
jest.mock('@/lib/use-basket', () => ({
  ...jest.requireActual('@/lib/use-basket'),
  useListPlan: () => (mockLoading
    ? { plan: undefined, products: [], loading: true }
    : { plan: mockPlan, products: mockPlan.items.map((item) => item.product), loading: false }),
}));

const mockState = {
  checked: ['a'],
  activeList: { id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines: [{ productId: 'b', quantity: 1 }, { productId: 'c', quantity: 1 }], checked: [], createdAt: '2026-12-01' },
  trips: [{ id: 't1', listName: 'Wocheneinkauf', storeId: 'rewe', finishedAt: '2026-12-12T10:00:00.000Z', itemCount: 1, total: 0.99, estimatedSaving: 0, unpricedCount: 0 }],
  getStore: (id: string) => ({ id, name: id === 'lidl' ? 'Lidl' : 'Rewe', distanceKm: 1 }),
  finishShopping: jest.fn(() => ({ id: 't1' })),
  clearList: jest.fn(),
  toggleChecked: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
const mockScreenOptions: { title?: string }[] = [];
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({ id: 't1' }),
    Stack: { Screen: ({ options }: { options: { title?: string } }) => { mockScreenOptions.push(options); return null; } },
  };
});

import ShoppingModeScreen from '@/app/einkaufsmodus';
import TripDoneScreen from '@/app/einkauf-fertig';

beforeEach(() => jest.clearAllMocks());

test('shopping mode: title like the basket button, one progress line, no second big headline', async () => {
  await render(<ShoppingModeScreen />);
  expect(mockScreenOptions.at(-1)?.title).toBe('Einkaufen bei Rewe');
  expect(screen.queryByText('Einkaufen bei Rewe')).not.toBeOnTheScreen();
  expect(screen.getByText('1 von 3 erledigt · ca. 2,29 €')).toBeOnTheScreen();
  expect(screen.getByLabelText('Fortschritt')).toHaveAccessibilityValue({ min: 0, max: 3, now: 1 });
  expect(screen.queryByText(/Teilsumme/)).toBeNull();
});

test('English shopping mode checks the same item and retains German prices and store names', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  await render(<LanguageProvider enabled><ShoppingModeScreen /></LanguageProvider>);
  expect(await screen.findByText('1 of 3 done · approx. 2,29 €')).toBeOnTheScreen();
  expect(mockScreenOptions.at(-1)?.title).toBe('Shop at Rewe');
  expect(screen.getByText('Cooking & baking')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('checkbox', { name: /Bananen/ }));
  expect(mockState.toggleChecked).toHaveBeenCalledWith('c');
  expect(screen.getByRole('button', { name: 'Finish shopping · 1 done' })).toBeOnTheScreen();
});

// Durchgang 13.12.2026: Fehlen Preise, ist „ca. 1,79 €“ nur ein Teil des Korbs; dann steht darunter dieselbe
// Beschriftung wie im Korb.
test('shopping mode names a partial sum „Teilsumme (2 von 3 Artikeln)“ like the Korb', async () => {
  const full = mockPlan;
  const [a, b, c] = full.items;
  mockPlan = {
    ...full, total: 1.79, pricedCount: 2, missingProductIds: ['c'], complete: false,
    items: [a, b, { ...c, storeId: undefined, observation: undefined, lineTotal: undefined }],
  };
  try {
    await render(<ShoppingModeScreen />);
    expect(screen.getByText('1 von 3 erledigt · ca. 1,79 €')).toBeOnTheScreen();
    expect(screen.getByText('Teilsumme (2 von 3 Artikeln)')).toBeOnTheScreen();
  } finally {
    mockPlan = full;
  }
});

test('a cheapest-per-item plan groups by store and keeps the unpriced item checkable separately', async () => {
  const saved = mockPlan;
  const products = [
    { ...product('a', 'Spaghetti'), prices: [observation(0.99)] },
    { ...product('b', 'Butter'), prices: [{ ...observation(0.8), storeId: 'lidl' as const }] },
    product('c', 'Bananen'),
  ];
  mockPlan = planForList(products.map(({ id }) => ({ productId: id, quantity: 1 })), products, ['rewe', 'lidl'], { kind: 'cheapest' })!;
  try {
    await render(<ShoppingModeScreen />);
    expect(mockScreenOptions.at(-1)?.title).toBe('Einkaufen in 2 Märkten');
    expect(screen.getByText('Zuerst Lidl')).toBeOnTheScreen();
    expect(screen.getByText('Dann Rewe')).toBeOnTheScreen();
    expect(screen.getByText('Ohne Preis')).toBeOnTheScreen();
    expect(screen.getByText('Teilsumme (2 von 3 Artikeln)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: /Bananen/ }));
    expect(mockState.toggleChecked).toHaveBeenCalledWith('c');
  } finally {
    mockPlan = saved;
  }
});

test('finishing with 1 of 3 done asks; „Alle 3 Artikel entfernen“ empties the basket', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<ShoppingModeScreen />);
  await fireEvent.press(screen.getByRole('button', { name: /Einkauf abschließen/ }));

  expect(alert).toHaveBeenCalledTimes(1);
  const [title, message, buttons] = alert.mock.calls[0] as [string, string, AlertButton[]];
  expect(title).toBe('Einkauf abschließen?');
  expect(message).toBe('1 von 3 Artikeln erledigt.');
  expect(buttons.map((button) => button.text)).toEqual(['Nur erledigte entfernen', 'Alle 3 Artikel entfernen', 'Abbrechen']);

  await act(async () => buttons[1].onPress?.());
  expect(mockState.finishShopping).toHaveBeenCalledTimes(1);
  expect(mockState.clearList).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/einkauf-fertig', params: { id: 't1' } });
});

test('„Nur erledigte entfernen“ keeps the open articles', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<ShoppingModeScreen />);
  await fireEvent.press(screen.getByRole('button', { name: /Einkauf abschließen/ }));
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons[0].onPress?.());
  expect(mockState.finishShopping).toHaveBeenCalledTimes(1);
  expect(mockState.clearList).not.toHaveBeenCalled();
});

test('everything done: no question', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockState.checked = ['a', 'b', 'c'];
  try {
    await render(<ShoppingModeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /Einkauf abschließen/ }));
    expect(alert).not.toHaveBeenCalled();
    expect(mockState.finishShopping).toHaveBeenCalledTimes(1);
  } finally {
    mockState.checked = ['a'];
  }
});

test('„Einkauf erledigt!“ has exactly one button „Zum Korb“; the rest is text', async () => {
  await render(<TripDoneScreen />);
  expect(screen.getByText('Einkauf erledigt!')).toBeOnTheScreen();
  expect(screen.getByText('Noch 2 Artikel im Korb')).toBeOnTheScreen();
  const buttons = screen.getAllByRole('button');
  expect(buttons).toHaveLength(1);
  expect(buttons[0]).toHaveAccessibleName('Zum Korb');
  await fireEvent.press(buttons[0]);
  expect(router.dismissTo).toHaveBeenCalledWith('/warenkorb');
});

test('„Einkauf erledigt!“: the market and Korb name line wraps next to the logos instead of running off screen', async () => {
  await render(<TripDoneScreen />);
  expect(StyleSheet.flatten(screen.getByText('Rewe · Wocheneinkauf').props.style)).toMatchObject({ flexShrink: 1 });
});

test('„Einkauf erledigt!“ itself never asks for a review; closing it leaves one pending request for the Korb', async () => {
  takePendingReview();
  const view = await render(<TripDoneScreen />);
  expect(hasPendingReview()).toBe(true);
  await view.unmount();
  expect(StoreReview.requestReview).not.toHaveBeenCalled();
  expect(takePendingReview()).toBe(true);
  expect(takePendingReview()).toBe(false);
});

test('while the Korb is loading: no „0 von 0 erledigt“, a loading line instead', async () => {
  mockLoading = true;
  try {
    await render(<ShoppingModeScreen />);
    expect(screen.getByText('Korb wird geladen …')).toBeOnTheScreen();
    expect(screen.queryByText(/0 von 0/)).not.toBeOnTheScreen();
  } finally {
    mockLoading = false;
  }
});
