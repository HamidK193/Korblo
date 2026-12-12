import { products } from '@/data/products';
import { buildInbox } from '@/lib/inbox';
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
