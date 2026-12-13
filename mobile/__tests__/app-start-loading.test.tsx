import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { products, type Product } from '@/data/products';
import { rememberViewedProduct, useRecentProducts } from '@/lib/recent-products';
import { AppStateProvider, useAppState } from '@/state/app-state';

// Erster Start: Die App wartet nie auf das Netz. Der gespeicherte Zustand reicht für `loaded`,
// Preise und das Nachschlagen im Katalog laufen danach im Hintergrund.

let mockResolvePrices: (products: Product[]) => void = () => undefined;
const mockLoadRealProducts = jest.fn(() => new Promise<Product[]>((resolve) => { mockResolvePrices = resolve; }));
const mockClearBasicsCache = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/prices', () => ({ ...jest.requireActual('@/lib/prices'), loadRealProducts: () => mockLoadRealProducts() }));
jest.mock('@/lib/basics', () => ({ ...jest.requireActual('@/lib/basics'), clearBasicsCache: () => mockClearBasicsCache() }));

const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockLoadRealProducts.mockClear();
  mockClearBasicsCache.mockClear();
});

test('ohne Zwischenspeicher ist die App geladen, während die Preise noch laden', async () => {
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  expect(mockLoadRealProducts).toHaveBeenCalled();
  // Noch keine Antwort: Demo-Daten mit dem Hinweis „Preise werden geladen …“.
  expect(result.current.priceData).toEqual({ kind: 'demo', reloading: true, background: true });
  const before = result.current.priceData;

  await act(async () => mockResolvePrices([]));
  await waitFor(() => expect(result.current.priceData.reloading).toBe(false));
  expect(result.current.priceData).not.toBe(before);
  expect(result.current.priceData).toEqual({ kind: 'demo', reloading: false });
});

test('reloadPrices leert den Basics-Zwischenspeicher und setzt ein neues priceData', async () => {
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await act(async () => mockResolvePrices([]));
  await waitFor(() => expect(result.current.priceData.reloading).toBe(false));
  const before = result.current.priceData;

  await act(async () => result.current.reloadPrices());
  expect(mockClearBasicsCache).toHaveBeenCalledTimes(1);
  await act(async () => mockResolvePrices([]));
  await waitFor(() => expect(result.current.priceData.reloading).toBe(false));
  expect(result.current.priceData).not.toBe(before);
});

test('ein Schnappschuss aus saved.catalog bleibt nach dem ersten Speichern erhalten', async () => {
  const snapshot: Product = {
    id: 'gtin_4000000000001', name: 'Hafermilch Barista', brand: 'Testmarke', categoryId: 'molkerei-eier', packageSize: '1 l',
    unitAmount: 1, unit: 'l', imageUrl: '', prices: [], history: [],
  };
  await AsyncStorage.setItem('preisfuchs-state-v1', JSON.stringify({
    storesFromOsm: false, onboarded: true,
    lists: [{ id: 'a', name: 'Einkauf', emoji: '🛒', lines: [{ productId: snapshot.id, quantity: 1 }], checked: [], createdAt: '2026-12-01T00:00:00.000Z' }],
    activeListId: 'a', favorites: [], catalog: [snapshot],
  }));
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  // Eine Änderung löst das (entprellte) Speichern aus.
  await act(async () => result.current.addToCart('milk_15'));
  await waitFor(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem('preisfuchs-state-v1'))!);
    expect(saved.lists[0].lines).toHaveLength(2);
    expect(saved.catalog.map((product: Product) => product.id)).toContain(snapshot.id);
  });
  await act(async () => mockResolvePrices([]));
});

test('„Alle Daten löschen“ entfernt auch „Zuletzt angesehen“ und die Ansicht Kacheln/Liste', async () => {
  await AsyncStorage.setItem('korblo-recent-products-v1', '[]');
  await AsyncStorage.setItem('korblo-view-v1', 'list');
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await act(async () => result.current.resetAllData());
  await waitFor(async () => {
    expect(await AsyncStorage.getItem('korblo-recent-products-v1')).toBeNull();
    expect(await AsyncStorage.getItem('korblo-view-v1')).toBeNull();
  });
  await act(async () => mockResolvePrices([]));
});

test('„Alle Daten löschen“ leert „Zuletzt angesehen“ sofort, nicht erst nach dem Neustart', async () => {
  const { result } = await renderHook(() => ({ app: useAppState(), recent: useRecentProducts() }), { wrapper });
  await waitFor(() => expect(result.current.app.loaded).toBe(true));
  await act(async () => rememberViewedProduct(products[0]));
  expect(result.current.recent.map((product) => product.id)).toEqual([products[0].id]);
  await act(async () => result.current.app.resetAllData());
  expect(result.current.recent).toEqual([]);
  await act(async () => mockResolvePrices([]));
});
