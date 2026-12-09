import { routeUrl } from '@/lib/maps';
import { formatPeriods, isNationwideHoliday, openingStatus, parseOpeningHours } from '@/lib/opening-hours';

// Lokale Zeit: Monat 0-basiert. 10.12.2026 ist ein Donnerstag, 12.12.2026 ein Samstag.
const at = (year: number, month: number, day: number, hours: number, minutes = 0) => new Date(year, month - 1, day, hours, minutes);

describe('parseOpeningHours', () => {
  test('separate rules per day: Saturday keeps its own closing time', () => {
    const hours = parseOpeningHours('Mo-Fr 08:00-20:00; Sa 08:00-18:00')!;
    expect(formatPeriods(hours.days[0])).toBe('08:00 – 20:00');
    expect(formatPeriods(hours.days[5])).toBe('08:00 – 18:00');
    expect(hours.days[6]).toEqual([]);
    expect(openingStatus(hours, at(2026, 12, 12, 19))).toEqual({ kind: 'closed' });
    expect(openingStatus(hours, at(2026, 12, 12, 17))).toEqual({ kind: 'open', until: '18:00' });
    expect(openingStatus(hours, at(2026, 12, 10, 19))).toEqual({ kind: 'open', until: '20:00' });
  });

  test('later rules override earlier ones, short hours and several periods', () => {
    const hours = parseOpeningHours('Mo-Sa 8:00-20:00; Sa 08:00-14:00; We 08:00-12:00,14:00-18:00')!;
    expect(formatPeriods(hours.days[5])).toBe('08:00 – 14:00');
    expect(formatPeriods(hours.days[2])).toBe('08:00 – 12:00, 14:00 – 18:00');
    expect(openingStatus(hours, at(2026, 12, 9, 13))).toEqual({ kind: 'closed' });
    expect(openingStatus(hours, at(2026, 12, 9, 15))).toEqual({ kind: 'open', until: '18:00' });
  });

  test('day lists, ranges over Sunday and additional rules after a comma', () => {
    expect(parseOpeningHours('Mo,We,Fr 09:00-17:00')!.days.map((day) => day.length)).toEqual([1, 0, 1, 0, 1, 0, 0]);
    expect(parseOpeningHours('Fr-Mo 10:00-16:00')!.days.map((day) => day.length)).toEqual([1, 0, 0, 0, 1, 1, 1]);
    const hours = parseOpeningHours('Mo-Fr 08:00-20:00, Sa 08:00-14:00')!;
    expect(formatPeriods(hours.days[5])).toBe('08:00 – 14:00');
    expect(formatPeriods(hours.days[4])).toBe('08:00 – 20:00');
  });

  test('public holidays: PH off closes on a nationwide holiday, without PH the status is unknown', () => {
    const christmas = at(2026, 12, 25, 10);
    const withHoliday = parseOpeningHours('Mo-Sa 07:00-22:00; Su,PH off')!;
    expect(withHoliday.holidays).toEqual([]);
    expect(openingStatus(withHoliday, christmas)).toEqual({ kind: 'closed' });
    expect(openingStatus(parseOpeningHours('Mo-Sa 07:00-22:00')!, christmas)).toEqual({ kind: 'holiday-unknown' });
    expect(openingStatus(parseOpeningHours('Mo-Sa 07:00-22:00; PH 10:00-14:00')!, christmas)).toEqual({ kind: 'open', until: '14:00' });
  });

  test('24/7, overnight hours and unclear values', () => {
    expect(openingStatus(parseOpeningHours('24/7')!, at(2026, 12, 13, 3))).toEqual({ kind: 'open', until: '24:00' });
    const late = parseOpeningHours('Mo-Su 18:00-02:00')!;
    expect(openingStatus(late, at(2026, 12, 10, 1))).toEqual({ kind: 'open', until: '02:00' });
    expect(parseOpeningHours('Mo-Sa 08:00-20:00; Dec 24 08:00-14:00')).toBeUndefined();
    expect(parseOpeningHours('sunrise-sunset')).toBeUndefined();
    expect(parseOpeningHours('PH off')).toBeUndefined();
    expect(parseOpeningHours('')).toBeUndefined();
  });
});

test('nationwide holidays including Easter-based days, not regional ones', () => {
  expect(isNationwideHoliday(at(2026, 1, 1, 12))).toBe(true);
  expect(isNationwideHoliday(at(2026, 10, 3, 12))).toBe(true);
  // Ostern 2026: 5. April → Karfreitag 3.4., Ostermontag 6.4., Himmelfahrt 14.5., Pfingstmontag 25.5.
  expect([at(2026, 4, 3, 9), at(2026, 4, 6, 9), at(2026, 5, 14, 9), at(2026, 5, 25, 9)].every(isNationwideHoliday)).toBe(true);
  expect(isNationwideHoliday(at(2026, 4, 5, 9))).toBe(false);
  // Fronleichnam 2026 (4.6.) gilt nur in einigen Ländern.
  expect(isNationwideHoliday(at(2026, 6, 4, 9))).toBe(false);
  expect(isNationwideHoliday(at(2026, 12, 9, 9))).toBe(false);
});

test('route links: Apple Maps on iPhone, Google Maps on Android, address when coordinates are missing', () => {
  const store = { name: 'Lidl', address: 'Musterstraße 1', latitude: 50.1, longitude: 8.6 };
  expect(routeUrl(store, 'ios')).toBe('https://maps.apple.com/?daddr=50.1%2C8.6');
  expect(routeUrl(store, 'android')).toBe('https://www.google.com/maps/dir/?api=1&destination=50.1%2C8.6');
  expect(routeUrl({ ...store, latitude: 0, longitude: 0 }, 'android'))
    .toBe('https://www.google.com/maps/dir/?api=1&destination=Lidl%2C%20Musterstra%C3%9Fe%201');
});
