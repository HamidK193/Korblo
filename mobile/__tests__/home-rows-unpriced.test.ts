import { favoriteProducts, recentlyViewed } from '@/lib/home-rows';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const item = (id: string, hasPrice: boolean): Product => ({
  id, name: `TEST ${id}`, brand: '', categoryId: 'sonstiges', packageSize: '1 l', unitAmount: 1, unit: 'l',
  imageUrl: '', prices: [], history: [], hasPrice,
});
const before = [...catalogProducts];
afterEach(() => catalogProducts.splice(0, catalogProducts.length, ...before));

// Betreiberentscheidung 14.12.2026: „Zuletzt angesehen“ nur mit Preis; was die Person gemerkt hat, bleibt.
test('recently viewed drops articles without a price, favourites keep them', () => {
  const priced = item('viewed-priced', true);
  const unpriced = item('viewed-unpriced', false);
  rememberCatalogProducts([priced, unpriced]);
  expect(recentlyViewed(null, [unpriced, priced]).map((product) => product.id)).toEqual(['viewed-priced']);
  expect(favoriteProducts(null, ['viewed-unpriced', 'viewed-priced']).map((product) => product.id)).toEqual(['viewed-unpriced', 'viewed-priced']);
});

test('a stored snapshot without a price is not shown either', () => {
  expect(recentlyViewed(null, [item('gone', false), item('gone-priced', true)]).map((product) => product.id)).toEqual(['gone-priced']);
});
