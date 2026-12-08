import type { Product } from '@/data/products';
import { compareBasket, dateRangeLabel, daysSince, shortDate } from '@/lib/pricing';

const item = (id: string, prices: [Product['prices'][number]['storeId'], number, string][]): Product => ({
  id, name: `TEST ${id}`, brand: 'TEST', categoryId: 'vorrat', packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '',
  history: [], prices: prices.map(([storeId, price, observedAt]) => ({ storeId, price, observedAt, source: 'TEST', demo: false })),
});

test('short dates drop the year only within the current year', () => {
  const now = new Date(2026, 11, 8);
  expect(shortDate('2026-12-05', now)).toBe('05.12.');
  expect(shortDate('2025-12-05', now)).toBe('05.12.25');
  expect(dateRangeLabel(['2026-12-06', '2026-12-04', '2026-12-05'], now)).toBe('04.–06.12.');
  expect(dateRangeLabel(['2026-11-28', '2026-12-06'], now)).toBe('28.11.–06.12.');
  expect(dateRangeLabel(['2026-12-05'], now)).toBe('05.12.');
  expect(dateRangeLabel([], now)).toBeUndefined();
  expect(daysSince('2026-11-29', now)).toBe(9);
});

test('the basket comparison ranks complete markets first and reports a two-market saving', () => {
  const products = [
    item('a', [['lidl', 1, '2026-12-01'], ['rewe', 2, '2026-12-02']]),
    item('b', [['lidl', 3, '2026-12-01'], ['rewe', 0.5, '2026-12-02']]),
  ];
  const lines = [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }];
  const result = compareBasket(lines, products, ['lidl', 'rewe']);
  expect(result.best).toMatchObject({ storeId: 'rewe', total: 4.5 });
  expect(result.singleBest?.storeId).toBe('rewe');
  expect(result.split?.total).toBe(2.5);
  expect(result.splitSaving).toBe(2);
  expect(compareBasket([], products, ['lidl'])).toEqual({ totals: [], splitSaving: 0 });
});
