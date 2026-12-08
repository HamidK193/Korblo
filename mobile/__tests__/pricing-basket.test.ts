import { daysSince, shortDate } from '@/lib/pricing';

test('short dates drop the year only within the current year', () => {
  const now = new Date(2026, 11, 8);
  expect(shortDate('2026-12-05', now)).toBe('05.12.');
  expect(shortDate('2025-12-05', now)).toBe('05.12.25');
  expect(daysSince('2026-11-29', now)).toBe(9);
});
