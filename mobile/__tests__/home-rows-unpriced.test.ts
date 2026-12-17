import { oftenBought, recentlyViewed } from '@/lib/home-rows';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const item = (id: string, hasPrice: boolean): Product => ({
  id, name: `TEST ${id}`, brand: '', categoryId: 'sonstiges', packageSize: '1 l', unitAmount: 1, unit: 'l',
  imageUrl: '', prices: [], history: [], hasPrice,
});
const before = [...catalogProducts];
afterEach(() => catalogProducts.splice(0, catalogProducts.length, ...before));

// Betreiberentscheidung 14.12.2026: „Zuletzt angesehen“ und Favoriten auf Start nur mit Preis (seit UX v3 in „Oft
// gekauft“, gleich wie iPhone und Website); Favoriten ohne Preis bleiben unter „Favoriten“ im Korb.
test('recently viewed and favourites in „Oft gekauft“ drop articles without a price', () => {
  const priced = item('viewed-priced', true);
  const unpriced = item('viewed-unpriced', false);
  rememberCatalogProducts([priced, unpriced]);
  expect(recentlyViewed(null, [unpriced, priced]).map((product) => product.id)).toEqual(['viewed-priced']);
  expect(oftenBought(null, [], ['viewed-unpriced', 'viewed-priced'], []).map((product) => product.id)).toEqual(['viewed-priced']);
});

test('a stored snapshot without a price is not shown either', () => {
  expect(recentlyViewed(null, [item('gone', false), item('gone-priced', true)]).map((product) => product.id)).toEqual(['gone-priced']);
});
