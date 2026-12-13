import type { PriceObservation, Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { offerCategories, offerListing } from '@/lib/offers';

// Synthetische Testdaten: Angebote = Streichpreis über dem Preis.
const price = (storeId: StoreId, value: number, regularPrice?: number, observedAt = '2026-12-08', member?: string): PriceObservation => ({
  storeId, price: value, regularPrice, observedAt, source: 'Open Prices', demo: false, member,
});
const item = (id: string, categoryId: string, prices: PriceObservation[], extra: Partial<Product> = {}): Product => ({
  id, name: id, brand: 'TEST', categoryId, packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '', history: [], prices, ...extra,
});

const ALL: StoreId[] = ['lidl', 'aldi', 'rewe'];
const butter = item('butter', 'molkerei-eier', [price('lidl', 1.99, 2.49), price('rewe', 1.79, 2.29, '2026-12-06'), price('aldi', 1.5)]);
const saft = item('saft', 'getraenke', [price('aldi', 0.99, 1.99, '2026-12-01')]);
const kaese = item('kaese', 'kaese', [price('rewe', 2.5, 2.8, '2026-12-09')]);
const nudeln = item('nudeln', 'vorrat', [price('lidl', 0.79)]);
const source = [butter, saft, kaese, nudeln];
const ids = (items: ReturnType<typeof offerListing>) => items.map(({ product, deal }) => `${product.id}@${deal.storeId}`);

test('per product the cheapest active offer; prices without a higher regular price are no offer', () => {
  const offers = offerListing({}, { nearby: null, storeIds: ALL, sort: 'price' }, source);
  // Butter: Aldi ist günstiger, aber ohne Streichpreis; das günstigste Angebot ist Rewe.
  expect(ids(offers)).toEqual(['saft@aldi', 'butter@rewe', 'kaese@rewe']);
});

test('several markets can be chosen; offers elsewhere fall away', () => {
  expect(ids(offerListing({}, { nearby: null, storeIds: ['lidl', 'aldi'], sort: 'price' }, source))).toEqual(['saft@aldi', 'butter@lidl']);
  expect(ids(offerListing({}, { nearby: null, storeIds: ['rewe'], sort: 'price' }, source))).toEqual(['butter@rewe', 'kaese@rewe']);
});

test('only offers of a retailer with a branch nearby count (Netto per retailer)', () => {
  const netto = item('netto-milch', 'molkerei-eier', [
    price('netto', 0.89, 1.19, '2026-12-08', 'Netto Marken-Discount'),
    price('netto', 0.99, 1.29, '2026-12-08', 'Netto Stavenhagen'),
  ]);
  const nearby = new Set(['netto', 'netto:Netto Stavenhagen']);
  expect(offerListing({}, { nearby, storeIds: ['netto'], sort: 'price' }, [netto])[0].deal.price).toBe(0.99);
  expect(offerListing({}, { nearby: null, storeIds: ['netto'], sort: 'price' }, [netto])[0].deal.price).toBe(0.89);
});

test('three sorts: newest first (default), highest discount, lowest price', () => {
  const options = { nearby: null, storeIds: ALL };
  expect(ids(offerListing({}, { ...options, sort: 'newest' }, source))).toEqual(['kaese@rewe', 'butter@rewe', 'saft@aldi']);
  expect(ids(offerListing({}, { ...options, sort: 'discount' }, source))).toEqual(['saft@aldi', 'butter@rewe', 'kaese@rewe']);
  expect(ids(offerListing({}, { ...options, sort: 'price' }, source))).toEqual(['saft@aldi', 'butter@rewe', 'kaese@rewe']);
});

test('category filter (main or extra aisle) and the number of offers per category', () => {
  const extra = item('frischkaese', 'molkerei-eier', [price('lidl', 1.1, 1.5)], { extraCategoryIds: ['kaese'] });
  const all = offerListing({}, { nearby: null, storeIds: ALL, sort: 'price' }, [...source, extra]);
  expect(offerCategories(all).map(({ category, count }) => [category.id, count])).toEqual([
    ['molkerei-eier', 2], ['kaese', 2], ['getraenke', 1],
  ]);
  const cheese = offerListing({}, { nearby: null, storeIds: ALL, sort: 'price', categoryId: 'kaese' }, [...source, extra]);
  expect(ids(cheese)).toEqual(['frischkaese@lidl', 'kaese@rewe']);
});
