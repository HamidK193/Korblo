jest.mock('@/lib/supabase', () => ({ supabase: null }));
// Bild als View mit onError, damit der Test einen Ladefehler auslösen kann.
jest.mock('expo-image', () => ({
  Image: ({ onError }: { onError?: () => void }) => require('react').createElement(require('react-native').View, { testID: 'basic-image', onError }),
}));
// Freigegebene KI-Bilder: alle Basics außer quark_1 (Start zeigt nur Karten mit Bild).
jest.mock('@/lib/ki-basic-images', () => {
  const image = { source: { uri: 'https://img.test/b.png' }, thumb: { uri: 'https://img.test/b-thumb.png' } };
  const map = new Map(Array.from({ length: 20 }, (_, index) => [`quark_${index}`, image]).filter(([id]) => id !== 'quark_1') as [string, typeof image][]);
  map.set('quark_500', image);
  return { useKiBasicImage: (id: string) => map.get(id), useKiBasicImages: () => map };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/state/app-state', () => ({
  useAppState: () => ({ priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false }, activeStoreIds: ['lidl', 'rewe'], nearby: null, storesFromOsm: true }),
}));
// Für die gerenderte Reihe: 14 Basics mit je einem Lidl-Angebot.
let mockData: { basics: BasicSummary[]; offers: Record<string, BasicOffer[]> } = { basics: [], offers: {} };
jest.mock('@/lib/basics', () => ({
  ...jest.requireActual('@/lib/basics'),
  loadBasicSummaries: async () => mockData.basics,
  loadAllBasicOffers: async () => mockData.offers,
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { router } from 'expo-router';

import { basicCard, basicCards, HomeBasics } from '@/components/home-basics';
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

const many = (count: number) => {
  const basics = Array.from({ length: count }, (_, index) => ({ ...summary, id: `quark_${index}` }));
  const offers = Object.fromEntries(basics.map((basic) => [basic.id, [offer({ id: `lidl-${basic.id}`, basicType: basic.id })]]));
  return { basics, offers };
};

test('basicCards keeps the order of the overview and stops at 12', () => {
  const cards = basicCards(many(14), ['lidl'], null);
  expect(cards).toHaveLength(12);
  expect(cards.map((card) => card.basic.id).slice(0, 2)).toEqual(['quark_0', 'quark_1']);
  expect(basicCards(undefined, ['lidl'], null)).toEqual([]);
});

test('the row is called „Günstig in deiner Nähe“ and „Alle“ opens the search with only Basics', async () => {
  mockData = many(14);
  await render(createElement(HomeBasics));
  expect(await screen.findByText('Günstig in deiner Nähe')).toBeOnTheScreen();
  expect(screen.getByText('Alle Marken, günstigster Preis je Menge')).toBeOnTheScreen();
  expect(screen.getByTestId('home-row-Günstig in deiner Nähe').props.data).toHaveLength(12);
  await fireEvent.press(screen.getByRole('button', { name: 'Alle' }));
  expect(router.navigate).toHaveBeenCalledWith({ pathname: '/suche', params: { nurBasics: '1' } });
});

test('on Start only Basics with an image; an image that fails to load removes its card', async () => {
  mockData = many(14);
  await render(createElement(HomeBasics));
  await screen.findByText('Günstig in deiner Nähe');
  const ids = () => (screen.getByTestId('home-row-Günstig in deiner Nähe').props.data as { basic: { id: string } }[]).map((card) => card.basic.id);
  expect(ids()).not.toContain('quark_1');
  expect(ids()).toHaveLength(12);
  await act(async () => { screen.getAllByTestId('basic-image', { includeHiddenElements: true })[0].props.onError(); });
  expect(ids()).not.toContain('quark_0');
});

test('a price from another package says „umgerechnet auf 500 g“ on the card, the same package says „je 500 g“', async () => {
  mockData = {
    basics: [summary, { ...summary, id: 'quark_2', name: 'Magerquark · 500 g' }],
    offers: {
      quark_500: [offer({ id: 'big', price: 1.49, comparablePrice: 0.75, packageAmount: 1000, packageLabel: '1 kg' })],
      quark_2: [offer({ id: 'same', basicType: 'quark_2', basicName: 'Magerquark · 500 g' })],
    },
  };
  await render(createElement(HomeBasics));
  await screen.findByText('Günstig in deiner Nähe');
  expect(screen.getByText('umgerechnet auf 500 g · 1 Markt')).toBeOnTheScreen();
  expect(screen.getByText('je 500 g · 1 Markt')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Speisequark · 500 g, ab 0,75\s€ umgerechnet auf 500 g, 1 Markt/ })).toBeOnTheScreen();
});
