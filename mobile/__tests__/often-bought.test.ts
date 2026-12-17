import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { rememberCatalogProducts, type Product } from '@/data/products';
import { buyingProfile, offersForYou, type HomeRowItem } from '@/lib/home-rows';
import { clearOftenBought, noteBought, OFTEN_BOUGHT_KEY, rankedOftenBought, useOftenBought } from '@/lib/often-bought';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

// „Oft gekauft“ und „Angebote für dich“ (docs/UX_V3_EINFACH.md, Regel 6): nur auf dem Gerät gezählt, ohne KI.

// Muss der erste Test sein: der Speicher liest den gespeicherten Stand beim ersten subscribe.
test('loads stored counts on first subscribe and adds new ones; broken entries are dropped', async () => {
  await AsyncStorage.setItem(OFTEN_BOUGHT_KEY, JSON.stringify({ milch: { n: 3, at: 10 }, kaputt: { n: 'x' }, null: null }));
  const { result } = await renderHook(() => useOftenBought());
  await waitFor(() => expect(result.current).toEqual({ milch: { n: 3, at: 10 } }));

  await act(async () => noteBought('milch', 20));
  expect(result.current.milch).toEqual({ n: 4, at: 20 });
  await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(OFTEN_BOUGHT_KEY)) ?? '{}')).toEqual({ milch: { n: 4, at: 20 } }));
});

describe('after the first load', () => {
  beforeEach(async () => {
    await act(async () => clearOftenBought());
    await AsyncStorage.clear();
  });

  test('most bought first; on a tie the one bought last', async () => {
    const { result } = await renderHook(() => useOftenBought());
    await act(async () => {
      noteBought('brot', 1);
      noteBought('milch', 2);
      noteBought('milch', 3);
      noteBought('eier', 4);
    });
    expect(rankedOftenBought(result.current)).toEqual(['milch', 'eier', 'brot']);
  });

  test('clearing removes the counts on the device', async () => {
    const { result } = await renderHook(() => useOftenBought());
    await act(async () => noteBought('milch', 1));
    await act(async () => clearOftenBought());
    expect(result.current).toEqual({});
    expect(await AsyncStorage.getItem(OFTEN_BOUGHT_KEY)).toBeNull();
  });
});

const product = (id: string, categoryId: string): Product => ({
  id, name: `TEST ${id}`, brand: '', categoryId, packageSize: '1 l', unitAmount: 1, unit: 'l',
  imageUrl: 'https://img.test/p.png', history: [],
  prices: [{ storeId: 'lidl', price: 1, source: 'Open Prices', observedAt: '2026-12-08', demo: false }],
});
const row = (id: string, categoryId: string, storeId: 'lidl' | 'aldi' = 'lidl'): HomeRowItem => {
  const item = product(id, categoryId);
  return { product: item, price: { ...item.prices[0], storeId } };
};

describe('Angebote für dich', () => {
  const offers = [row('a', 'vorrat'), row('b', 'molkerei-eier', 'aldi'), row('c', 'getraenke')];
  const reduced = [row('b', 'molkerei-eier', 'aldi'), row('d', 'molkerei-eier')];

  test('without history: offers then big discounts, nothing twice, order kept', () => {
    const result = offersForYou(offers, reduced, buyingProfile(null, {}, []));
    expect(result.personal).toBe(false);
    expect(result.items.map((item) => item.product.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  test('bought categories and markets of finished trips come first', () => {
    rememberCatalogProducts([product('milch', 'molkerei-eier')]);
    const byCategory = offersForYou(offers, reduced, buyingProfile(null, { milch: { n: 2 } }, []));
    expect(byCategory.personal).toBe(true);
    expect(byCategory.items.map((item) => item.product.id)).toEqual(['b', 'd', 'a', 'c']);

    const byStore = offersForYou(offers, reduced, buyingProfile(null, {}, [{ storeId: 'lidl', storeIds: ['aldi'] }]));
    expect(byStore.items.map((item) => item.product.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  test('at most 12 cards', () => {
    const many = Array.from({ length: 20 }, (_, index) => row(`x${index}`, 'vorrat'));
    expect(offersForYou(many, [], buyingProfile(null, {}, [])).items).toHaveLength(12);
  });
});
