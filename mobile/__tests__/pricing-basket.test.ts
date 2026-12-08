import type { PriceObservation } from '@/data/products';
import { compareOffers, daysSince, shortDate } from '@/lib/pricing';

test('short dates drop the year only within the current year', () => {
  const now = new Date(2026, 11, 8);
  expect(shortDate('2026-12-05', now)).toBe('05.12.');
  expect(shortDate('2025-12-05', now)).toBe('05.12.25');
  expect(daysSince('2026-11-29', now)).toBe(9);
});

test('offers: newest first by default, highest discount as the other order', () => {
  const deal = (id: string, observedAt: string, price: number, regularPrice: number): PriceObservation & { id: string } =>
    ({ id, storeId: 'lidl', price, regularPrice, observedAt, source: 'TEST', demo: false });
  const deals = [deal('alt-70', '2026-12-01', 0.3, 1), deal('neu-10', '2026-12-08', 0.9, 1), deal('neu-50', '2026-12-08', 0.5, 1)];
  expect([...deals].sort((a, b) => compareOffers(a, b, 'neu')).map((item) => item.id)).toEqual(['neu-50', 'neu-10', 'alt-70']);
  expect([...deals].sort((a, b) => compareOffers(a, b, 'rabatt')).map((item) => item.id)).toEqual(['alt-70', 'neu-50', 'neu-10']);
});
