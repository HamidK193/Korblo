import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import StoreDetailScreen from '@/app/markt/[id]';
import type { Product } from '@/data/products';
import { LANGUAGE_STORAGE_KEY, LanguageProvider } from '@/i18n/language';

// Synthetische Testdaten: ein Artikel mit Rewe-Preis im Korb.
const mockProduct: Product = {
  id: 'ux-test-butter', name: 'TEST Butter', brand: 'TEST', categoryId: 'molkerei-eier', packageSize: '250 g', unitAmount: 0.25, unit: 'kg',
  imageUrl: '', history: [],
  prices: [{ storeId: 'rewe', price: 2.29, regularPrice: 2.79, source: 'Open Prices', observedAt: '2026-12-03', demo: false }],
};
const mockStore: { id: string; name: string; address: string; distanceKm: number; latitude: number; longitude: number; branchCount: number; openingHours?: string } =
  { id: 'rewe', name: 'Rewe', address: 'TEST 1', distanceKm: 1.2, latitude: 0, longitude: 0, branchCount: 1 };
const mockState = {
  cart: [{ productId: 'ux-test-butter', quantity: 1 }], activeStoreIds: ['rewe'], toggleStore: jest.fn(),
  getStore: () => mockStore, branches: [], storesFromOsm: false, nearby: null, addToCart: jest.fn(),
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false },
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/data/products', () => ({ ...jest.requireActual('@/data/products'), productsFor: () => [mockProduct] }));
jest.mock('@/lib/use-basket', () => ({ useBasketProducts: () => ({ products: [mockProduct] }) }));
jest.mock('@/components/store-map', () => ({ StoreMap: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'rewe' }),
  Stack: { Screen: () => null },
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));

test('the market page says „DEIN KORB HIER“ and lists its prices without the chain on every card', async () => {
  await render(<StoreDetailScreen />);
  expect(screen.getByText('DEIN KORB HIER')).toBeOnTheScreen();
  expect(screen.queryByText(/LISTE/)).toBeNull();
  expect(screen.getByText('1 Artikel')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kacheln' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^TEST Butter, 250 g/ }).props.accessibilityLabel).not.toMatch(/bei Rewe/);
});

test('the Korb card is one button for TalkBack; with large text the count wraps instead of pushing the link out', async () => {
  await render(<StoreDetailScreen />);
  expect(screen.getByRole('button', { name: /^Dein Korb hier: .*1 von 1 Artikeln verfügbar\. Zum Marktvergleich$/ })).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByText('1 von 1 Artikeln verfügbar').props.style)).toMatchObject({ flexShrink: 1 });
});

test('opening hours with two periods may wrap next to the weekday', async () => {
  mockStore.openingHours = 'Mo-Sa 08:00-12:00,14:00-20:00';
  try {
    await render(<StoreDetailScreen />);
    const periods = screen.getAllByText('08:00 – 12:00, 14:00 – 20:00');
    expect(periods).toHaveLength(6);
    expect(StyleSheet.flatten(periods[0].props.style)).toMatchObject({ flexShrink: 1, textAlign: 'right' });
  } finally {
    delete mockStore.openingHours;
  }
});

test('Turkish market detail keeps the chain, nearby address and original price', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'tr');
  await render(<LanguageProvider enabled><StoreDetailScreen /></LanguageProvider>);
  expect(await screen.findByText('Rewe marketinde gözlemlenenler')).toBeOnTheScreen();
  expect(screen.getByText('En yakın şube: TEST 1')).toBeOnTheScreen();
  expect(screen.getAllByText('2,29 €').length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: /^Bu markette sepetin: .*Marketleri karşılaştır$/ })).toBeOnTheScreen();
});
