import type { PriceObservation, Product } from '@/data/products';
import { resultCountText } from '@/lib/unpriced';
import { pricedThenCatalog } from '@/lib/use-catalog-search';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const observation = (demo?: boolean): PriceObservation => ({
  storeId: 'rewe', price: 1.29, observedAt: '2026-12-03', source: 'Open Prices', demo,
} as PriceObservation);
const item = (id: string, prices: PriceObservation[] = [], extra: Partial<Product> = {}): Product => ({
  id, name: id, brand: '', categoryId: 'obst', packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '',
  prices, history: [], ...extra,
});

test('priced local matches come before the alphabetical catalog pages, each article once', () => {
  const local = [item('apfel'), item('zitrone', [observation()]), item('demo-birne', [observation(true)])];
  const remote = [item('ananas'), item('apfel'), item('banane'), item('zitrone', [observation()], { imageUrl: 'z.png' })];
  const merged = pricedThenCatalog(local, remote);
  expect(merged.map((product) => product.id)).toEqual(['zitrone', 'ananas', 'apfel', 'banane']);
  // Die Katalogseite liefert die neueren Daten für den vorgezogenen Artikel.
  expect(merged[0].imageUrl).toBe('z.png');
  // Solange der Katalog lädt, stehen die Artikel mit Preis schon da; Demo-Preise zählen nicht.
  expect(pricedThenCatalog(local, []).map((product) => product.id)).toEqual(['zitrone']);
});

test('a family duplicate without price on a catalog page does not push out the priced article', () => {
  const priced = item('milch-a', [observation()], { familyKey: 'milch', sizeKey: '1 l' });
  const unpriced = item('milch-b', [], { familyKey: 'milch', sizeKey: '1 l', imageUrl: 'b.png' });
  expect(pricedThenCatalog([priced], [item('apfel'), unpriced]).map((product) => product.id)).toEqual(['milch-a', 'apfel']);
});

test('the count above the results names priced articles and more pages instead of "geladene Produkte"', () => {
  expect(resultCountText(40, 12, true)).toBe('40 Artikel · 12 mit Preis · mehr beim Weiterscrollen');
  expect(resultCountText(7, 2, false)).toBe('7 Artikel · 2 mit Preis');
  expect(resultCountText(3, 3, false)).toBe('3 Artikel mit Preis');
  expect(resultCountText(0, 0, false)).toBe('');
});
