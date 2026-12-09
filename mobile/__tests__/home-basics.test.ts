jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/state/app-state', () => ({ useAppState: () => ({}) }));

import { basicCard } from '@/components/home-basics';
import type { BasicOffer, BasicSummary } from '@/lib/basics';

const summary: BasicSummary = {
  id: 'quark_500', name: 'Speisequark · 500 g', referenceAmount: 500, referenceUnit: 'g',
  // Die Übersicht zählt alle Händler und nennt das neueste Datum – die Karte nutzt sie nicht für den Preis.
  offerCount: 4, retailerCount: 3, minComparablePrice: 0.49, newestObservedAt: '2026-12-09',
};

const offer = (overrides: Partial<BasicOffer>): BasicOffer => ({
  id: 'x', basicType: 'quark_500', basicName: 'Speisequark · 500 g', productName: 'Magerquark', brandName: 'Milbona',
  retailerName: 'Lidl', retailerKey: 'lidl', price: 0.79, comparablePrice: 0.79, referenceAmount: 500, referenceUnit: 'g',
  packageAmount: 500, packageUnit: 'g', packageLabel: '500 g', observedAt: '2026-12-02', requiresApp: false, ...overrides,
});

test('W12: a Basics card shows price, date and market count of the same standard-chain offers as the product page', () => {
  const card = basicCard(summary, [
    offer({ id: 'farm', retailerName: 'Hofladen Beispiel', retailerKey: 'hofladen beispiel', price: 0.49, comparablePrice: 0.49, observedAt: '2026-12-09' }),
    offer({ id: 'lidl' }),
    offer({ id: 'rewe', retailerName: 'REWE', retailerKey: 'rewe', brandName: 'ja!', price: 0.89, comparablePrice: 0.89, observedAt: '2026-12-08' }),
  ], ['lidl', 'rewe']);
  expect(card).toBeDefined();
  expect(card!.best).toMatchObject({ storeId: 'lidl', price: 0.79, observedAt: '2026-12-02' });
  expect(card!.markets).toBe(2);
  expect(card!.product.packageSize).toBe('500 g');
});

test('W12: without an offer of a standard chain there is no card', () => {
  expect(basicCard(summary, [offer({ retailerName: 'Hofladen Beispiel', retailerKey: 'hofladen beispiel' })], ['lidl'])).toBeUndefined();
  expect(basicCard(summary, undefined, ['lidl'])).toBeUndefined();
});
