import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import { clearRecentProducts, rememberViewedProduct, useRecentProducts } from '@/lib/recent-products';

const product = (id: string): Product => ({
  id, name: `Produkt ${id}`, brand: 'TEST', categoryId: 'vorrat', packageSize: '500 g', unitAmount: 0.5, unit: 'kg',
  imageUrl: '', history: [1.2, 1.1],
  prices: [{ storeId: 'lidl', price: 1, source: 'Open Prices', observedAt: '2026-12-01', demo: false }],
});

const stored = async () => JSON.parse((await AsyncStorage.getItem('korblo-recent-products-v1')) ?? '[]') as Product[];

// Muss der erste Test sein: der Speicher liest den gespeicherten Stand beim ersten subscribe.
test('loads the stored list on first subscribe; a newly opened product goes in front', async () => {
  await AsyncStorage.setItem('korblo-recent-products-v1', JSON.stringify([product('x'), { broken: true }, product('y')]));
  const { result } = await renderHook(() => useRecentProducts());
  await waitFor(() => expect(result.current.map((item) => item.id)).toEqual(['x', 'y']));
  expect(result.current[0].prices).toEqual([]);

  await act(async () => rememberViewedProduct(product('z')));
  expect(result.current.map((item) => item.id)).toEqual(['z', 'x', 'y']);
});

describe('after the first load', () => {
  beforeEach(async () => {
    await act(async () => clearRecentProducts());
    await AsyncStorage.clear();
  });

  test('newest first; opening again moves to the front without duplicates; snapshot without prices', async () => {
    const { result } = await renderHook(() => useRecentProducts());
    expect(result.current).toEqual([]);

    await act(async () => {
      rememberViewedProduct(product('a'));
      rememberViewedProduct(product('b'));
      rememberViewedProduct(product('a'));
    });
    expect(result.current.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result.current[0]).toMatchObject({ name: 'Produkt a', prices: [], history: [] });
    await waitFor(async () => expect((await stored()).map((item) => item.id)).toEqual(['a', 'b']));
    expect((await stored())[0]).toMatchObject({ prices: [], history: [] });
  });

  test('keeps at most 12 products', async () => {
    const { result } = await renderHook(() => useRecentProducts());
    await act(async () => {
      for (let index = 1; index <= 15; index += 1) rememberViewedProduct(product(`p${index}`));
    });
    expect(result.current).toHaveLength(12);
    expect(result.current[0].id).toBe('p15');
    expect(result.current[11].id).toBe('p4');
    await waitFor(async () => expect(await stored()).toHaveLength(12));
  });

  test('clearRecentProducts empties the list and the stored key', async () => {
    const { result } = await renderHook(() => useRecentProducts());
    await act(async () => rememberViewedProduct(product('a')));
    await waitFor(async () => expect(await stored()).toHaveLength(1));

    await act(async () => clearRecentProducts());
    expect(result.current).toEqual([]);
    await waitFor(async () => expect(await AsyncStorage.getItem('korblo-recent-products-v1')).toBeNull());
  });
});
