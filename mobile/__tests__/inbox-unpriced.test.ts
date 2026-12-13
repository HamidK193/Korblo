import { products } from '@/data/products';
import { buildInbox, offersEntryDate } from '@/lib/inbox';
import { cheapestPrice, discountPercent, priceLevel } from '@/lib/pricing';

// Build 10 stürzte im Emulator ab: Ein Katalogartikel ohne Preis ließ die Wochenangebote im
// Posteingang an discountPercent(undefined) scheitern („Cannot read property 'regularPrice'“).
const unpriced = { ...products[0], id: 'ohne_preis', prices: [] };

test('a product without any price neither breaks the inbox nor the price helpers', () => {
  const notifications = { priceAlerts: true, cartChanges: true, weeklyOffers: true, weekday: 'Mo', quietHours: true } as const;
  expect(() => buildInbox({ products: [unpriced, ...products], alarms: [], activeStoreIds: ['lidl'], notifications })).not.toThrow();
  expect(cheapestPrice(unpriced)).toBeUndefined();
  expect(discountPercent(undefined)).toBeUndefined();
  expect(() => priceLevel({ ...unpriced, history: [1, 2] })).not.toThrow();
});

// Durchgang 13.12.: Am Sonntag zeigte der Eintrag „Angebote …“ den kommenden Montag als „Stand“, also ein
// Datum in der Zukunft. Jetzt: Montag der Woche, sonntags das heutige Datum.
test('the weekly offers entry is never dated in the future', () => {
  expect(offersEntryDate(new Date(2026, 11, 13, 12))).toBe('2026-12-13'); // Sonntag
  expect(offersEntryDate(new Date(2026, 11, 14, 0, 30))).toBe('2026-12-14'); // Montag kurz nach Mitternacht
  expect(offersEntryDate(new Date(2026, 11, 17, 18))).toBe('2026-12-14'); // Donnerstag
  expect(offersEntryDate(new Date(2026, 11, 19, 23, 50))).toBe('2026-12-14'); // Samstag spät
});
