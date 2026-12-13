import type { PriceObservation, Product } from '@/data/products';
import { offerCountText, resultCountText } from '@/lib/unpriced';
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

test('the count in the result bar reads „33 Treffer“ and „274 Angebote“ like the website', () => {
  expect(resultCountText(33)).toBe('33 Treffer');
  expect(resultCountText(1)).toBe('1 Treffer');
  expect(resultCountText(0)).toBe('0 Treffer');
  // Der Katalog lädt seitenweise: weitere Treffer beim Weiterscrollen.
  expect(resultCountText(50, true)).toBe('50+ Treffer');
  expect(resultCountText(1234)).toBe('1.234 Treffer');
  expect(offerCountText(274)).toBe('274 Angebote');
  expect(offerCountText(1)).toBe('1 Angebot');
});
