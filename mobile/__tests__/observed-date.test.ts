import { daysBetween, germanDay, observedDateLabel, observedDateText, observedRangeLabel, observedRangeText } from '@/lib/observed-date';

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

// Filter „Höchstens 14 Tage alt“ (docs/SUCHE.md): Kalendertag in deutscher Zeit.
test('German calendar day: CET in winter, CEST in summer, dates stay as they are', () => {
  expect(germanDay('2026-12-03')).toBe('2026-12-03');
  expect(germanDay('2026-11-24T23:30:00+00:00')).toBe('2026-11-25');
  expect(germanDay('2026-11-24T22:59:59Z')).toBe('2026-11-24');
  expect(germanDay('2026-06-30T22:30:00Z')).toBe('2026-07-01');
  expect(germanDay('2026-06-30T21:30:00Z')).toBe('2026-06-30');
  // Sommerzeit 2026: 29.03. 01:00 UTC bis 25.10. 01:00 UTC.
  expect(germanDay('2026-03-28T23:30:00Z')).toBe('2026-03-29');
  expect(germanDay('2026-03-29T22:30:00Z')).toBe('2026-03-30');
  expect(germanDay('2026-10-24T22:30:00Z')).toBe('2026-10-25');
  expect(germanDay('2026-10-25T22:30:00Z')).toBe('2026-10-25');
  expect(germanDay('2026-12-31T23:30:00Z')).toBe('2027-01-01');
  // Supabase liefert Mikrosekunden.
  expect(germanDay('2026-12-08T23:15:30.123456+00:00')).toBe('2026-12-09');
  expect(germanDay('kein Datum')).toBeUndefined();
  expect(daysBetween('2026-11-25', '2026-12-09')).toBe(14);
});
