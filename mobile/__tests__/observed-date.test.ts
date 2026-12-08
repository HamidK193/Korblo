import { observedDateLabel, observedDateText, observedRangeLabel, observedRangeText } from '@/lib/observed-date';

// Betreiberentscheidung 08.12.2026: am Preis nur „03.12.26“, vorgelesen mit ganzem Datum.
test('shows only the date as TT.MM.JJ', () => {
  expect(observedDateText('2026-12-03')).toBe('03.12.26');
  expect(observedDateText('2026-12-03T08:15:00Z')).toBe('03.12.26');
  expect(observedDateText('2025-01-09')).toBe('09.01.25');
});

test('screen readers hear the meaning, stale prices with a warning', () => {
  expect(observedDateLabel('2026-12-03')).toBe('Beobachtet am 03.12.2026');
  expect(observedDateLabel('2026-10-02', true)).toBe('Beobachtet am 02.10.2026, möglicherweise veraltet');
});

test('several observations show one compact range, always with the year', () => {
  expect(observedRangeText(['2026-12-03', '2026-12-01', '2026-12-02'])).toBe('01.–03.12.26');
  expect(observedRangeText(['2026-11-28', '2026-12-03'])).toBe('28.11.–03.12.26');
  expect(observedRangeText(['2025-12-28', '2026-01-03'])).toBe('28.12.25–03.01.26');
  expect(observedRangeText(['2026-12-03', '2026-12-03T10:00:00Z'])).toBe('03.12.26');
  expect(observedRangeText([])).toBeUndefined();
  expect(observedRangeLabel(['2026-12-01', '2026-12-03'])).toBe('Beobachtet zwischen 01.12.2026 und 03.12.2026');
  expect(observedRangeLabel(['2026-12-03'])).toBe('Beobachtet am 03.12.2026');
});
