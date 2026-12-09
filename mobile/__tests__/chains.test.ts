import { chainForOsmTags, chainForRetailer, chains, chainTable, knownChainForRetailer, normalizeRetailerName } from '@/data/stores';

// data/chains.json ist die eine Ketten-Tabelle (docs/KETTEN.md); die App liest ihre Kopie
// mobile/src/data/chains.json, weil Metro nur Dateien in mobile/ bündelt.
const repoTable = require('../../data/chains.json');
const appTable = require('../src/data/chains.json');
const cases: { cases: { retailer: string; chain: string | null; standard: string | null }[] } = require('../../data/fixtures/chain-cases.json');

test('the app copy equals data/chains.json (after a change: cp data/chains.json mobile/src/data/chains.json)', () => {
  expect(appTable).toEqual(repoTable);
});

test('the nine standard chains in app order, each with a logo', () => {
  expect(chains.map((chain) => chain.id)).toEqual(['lidl', 'aldi_nord', 'aldi', 'rewe', 'edeka', 'kaufland', 'penny', 'netto', 'norma']);
  for (const chain of chains) expect(chain.logo).toBeDefined();
  for (const alias of chainTable.flatMap((chain) => chain.aliases)) expect(normalizeRetailerName(alias)).toBe(alias);
});

test.each(cases.cases)('chain detection like web and iPhone: "$retailer"', ({ retailer, chain, standard }) => {
  expect(knownChainForRetailer(retailer)?.id ?? null).toBe(chain);
  expect(chainForRetailer(retailer) ?? null).toBe(standard);
});

test('OpenStreetMap tags: brand:wikidata first, then brand, name and operator', () => {
  expect(chainForOsmTags({ brand: 'Netto', 'brand:wikidata': 'Q879858' })).toBe('netto');
  expect(chainForOsmTags({ brand: 'Netto', 'brand:wikidata': 'Q552652', name: 'Netto Marken-Discount' })).toBeUndefined();
  expect(chainForOsmTags({ brand: 'Netto', name: 'Netto Marken-Discount' })).toBe('netto');
  expect(chainForOsmTags({ brand: 'ALDI', name: 'Aldi' })).toBeUndefined();
  expect(chainForOsmTags({ name: 'EDEKA Müller' })).toBe('edeka');
  expect(chainForOsmTags({ brand: 'dm', name: 'dm-drogerie markt' })).toBeUndefined();
  expect(chainForOsmTags({ operator: 'Lidl Vertriebs-GmbH' })).toBe('lidl');
  expect(chainForOsmTags({})).toBeUndefined();
});
