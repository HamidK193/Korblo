import {
  chainForOsmTags, chainForRetailer, chainForStoredId, chainMemberForRetailer, chains, chainTable,
  knownChainForRetailer, marketForOsmTags, marketForRetailer, nearbyMarketKeys, normalizeRetailerName,
} from '@/data/stores';

// data/chains.json ist die eine Ketten-Tabelle (docs/KETTEN.md); die App liest ihre Kopie
// mobile/src/data/chains.json, weil Metro nur Dateien in mobile/ bündelt.
const repoTable = require('../../data/chains.json');
const appTable = require('../src/data/chains.json');
type ChainCase = { retailer: string; chain: string | null; member?: string | null; standard: string | null };
const cases: { cases: ChainCase[] } = require('../../data/fixtures/chain-cases.json');

test('the app copy equals data/chains.json (after a change: cp data/chains.json mobile/src/data/chains.json)', () => {
  expect(appTable).toEqual(repoTable);
});

test('the ten standard chains in app order, without bundled logos (they come from the database)', () => {
  expect(chains.map((chain) => chain.id)).toEqual(['lidl', 'aldi_nord', 'aldi', 'rewe', 'edeka', 'kaufland', 'penny', 'netto', 'norma', 'combi']);
  for (const chain of chains) expect(chain).not.toHaveProperty('logo');
  const aliases = chainTable.flatMap((chain) => [...chain.aliases, ...(chain.members ?? []).flatMap((member) => member.aliases)]);
  for (const alias of aliases) expect(normalizeRetailerName(alias)).toBe(alias);
  expect(new Set(aliases).size).toBe(aliases.length);
});

test('each chain names its retailer either itself or through its members', () => {
  for (const chain of chainTable) {
    if (chain.members?.length) expect(chain.retailerId).toBeUndefined();
    else expect(chain.retailerId).toEqual(expect.any(String));
  }
});

test.each(cases.cases)('chain detection like web and iPhone: "$retailer"', ({ retailer, chain, member, standard }) => {
  expect(knownChainForRetailer(retailer)?.id ?? null).toBe(chain);
  expect(chainForRetailer(retailer) ?? null).toBe(standard);
  expect(chainMemberForRetailer(retailer) ?? null).toBe(member ?? null);
});

describe('Netto: two retailers, one chain', () => {
  test('retailer names give the chain and the company', () => {
    expect(marketForRetailer('Netto (Stavenhagen)')).toEqual({ chainId: 'netto', member: 'netto_dansk' });
    expect(marketForRetailer('Netto Marken-Discount')).toEqual({ chainId: 'netto', member: 'netto_md' });
    expect(marketForRetailer('Netto')).toEqual({ chainId: 'netto', member: undefined });
    expect(marketForRetailer('Lidl')).toEqual({ chainId: 'lidl', member: undefined });
    expect(marketForRetailer('Aldi')).toBeUndefined();
  });

  test('nearby keys per chain and per company (scopedToNearby in lib/pricing.ts decides with them)', () => {
    const keys = nearbyMarketKeys([{ chainId: 'netto', member: 'netto_md' }, { chainId: 'lidl' }]);
    expect([...keys].sort()).toEqual(['lidl', 'netto', 'netto:netto_md']);
    expect([...nearbyMarketKeys([{ chainId: 'netto' }])]).toEqual(['netto']);
  });

  test('saved ids keep working', () => {
    expect(chainForStoredId('netto')).toBe('netto');
    expect(chainForStoredId('netto_dansk')).toBe('netto');
    expect(chainForStoredId('netto_md')).toBe('netto');
    expect(chainForStoredId('aldi_sued')).toBe('aldi');
    expect(chainForStoredId('dm')).toBeUndefined();
    expect(chainForStoredId(42)).toBeUndefined();
  });
});

test('OpenStreetMap tags: brand:wikidata first, then brand, name and operator', () => {
  expect(chainForOsmTags({ brand: 'Netto', 'brand:wikidata': 'Q879858' })).toBe('netto');
  expect(marketForOsmTags({ brand: 'Netto', 'brand:wikidata': 'Q552652', name: 'Netto Marken-Discount' }))
    .toEqual({ chainId: 'netto', member: 'netto_dansk' });
  expect(marketForOsmTags({ brand: 'Netto', 'brand:wikidata': 'Q879858' })).toEqual({ chainId: 'netto', member: 'netto_md' });
  expect(chainForOsmTags({ brand: 'Netto', name: 'Netto Marken-Discount' })).toBe('netto');
  // Ohne Wikidata wie der Backend-Job: „Netto Marken-Discount“ bzw. „Netto“ allein → Netto Marken-Discount.
  expect(marketForOsmTags({ brand: 'Netto', name: 'Netto Marken-Discount' })).toEqual({ chainId: 'netto', member: 'netto_md' });
  expect(marketForOsmTags({ brand: 'Netto' })).toEqual({ chainId: 'netto', member: 'netto_md' });
  expect(marketForOsmTags({ name: 'Netto Stavenhagen' })).toEqual({ chainId: 'netto', member: 'netto_dansk' });
  expect(chainForOsmTags({ brand: 'ALDI', name: 'Aldi' })).toBeUndefined();
  expect(chainForOsmTags({ name: 'EDEKA Müller' })).toBe('edeka');
  expect(chainForOsmTags({ brand: 'dm', name: 'dm-drogerie markt' })).toBeUndefined();
  expect(chainForOsmTags({ operator: 'Lidl Vertriebs-GmbH' })).toBe('lidl');
  expect(chainForOsmTags({})).toBeUndefined();
});
