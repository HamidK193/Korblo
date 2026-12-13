import type { PriceObservation, Product } from '@/data/products';
import { knownBrandType } from '@/lib/catalog';
import {
  DEFAULT_OFFER_SORT, DEFAULT_RADIUS_KM, DEFAULT_SEARCH_FILTERS, OFFER_SORTS, RADIUS_OPTIONS, SEARCH_SORTS, activeFilterChips,
  branchDistanceKm, effectiveSort, filterCount, hasBioWord, isBioProduct, isOfferPrice, isPrivateLabel, isRecentObservation,
  marketsLabel, nearestRadius, searchComparator, searchSorts, todayInGermany, withRecentPrices, withoutFilter, withoutFilters,
  type DistanceBranch, type SearchFilters,
} from '@/lib/search-filters';
import { sortPricedFirst } from '@/lib/unpriced';

test('radius: same steps as web and iPhone, default 5 km, other values to the nearest step', () => {
  expect(RADIUS_OPTIONS).toEqual([2, 5, 10, 15, 25]);
  expect(DEFAULT_RADIUS_KM).toBe(5);
  expect(nearestRadius(30)).toBe(25);
  expect(nearestRadius(100)).toBe(25);
  expect(nearestRadius(1)).toBe(2);
  expect(nearestRadius(12)).toBe(10);
  expect(nearestRadius(20)).toBe(15);
  expect(nearestRadius(7.5)).toBe(5);
  expect(nearestRadius('15')).toBe(15);
  expect(nearestRadius(undefined)).toBe(5);
  expect(nearestRadius(0)).toBe(5);
  expect(nearestRadius(Number.NaN)).toBe(5);
});

test('Bio: label from product data, otherwise the whole word in name or brand', () => {
  expect(hasBioWord('Bio-Milch 3,8 %')).toBe(true);
  expect(hasBioWord('Joghurt mild (bio)')).toBe(true);
  expect(hasBioWord('Biotin Kapseln')).toBe(false);
  expect(hasBioWord('Biomilch')).toBe(false);
  expect(hasBioWord('Bioäpfel')).toBe(false);
  const product = (name: string, brand = '', labels?: string[]) =>
    ({ name, brand, info: labels ? { labels, ean: '', nutrition: {} } : undefined }) as Pick<Product, 'name' | 'brand' | 'info'>;
  expect(isBioProduct(product('Vollmilch', 'Alnatura', ['Bio']))).toBe(true);
  expect(isBioProduct(product('Vollmilch', 'REWE Bio'))).toBe(true);
  expect(isBioProduct(product('Vollmilch', 'Bioland'))).toBe(false);
  expect(isBioProduct(product('Vollmilch', 'Weihenstephan', ['Vegetarisch']))).toBe(false);
});

test('Nur Angebote: marked offers and strike prices', () => {
  expect(isOfferPrice({ price: 1, isOffer: true })).toBe(true);
  expect(isOfferPrice({ price: 1, regularPrice: 1.5 })).toBe(true);
  expect(isOfferPrice({ price: 1, regularPrice: 1, isOffer: false })).toBe(false);
  expect(isOfferPrice({ price: 1 })).toBe(false);
});

describe('sorting', () => {
  type Item = Pick<Product, 'id' | 'unit' | 'unitAmount'> & { shown?: { price: number; regularPrice?: number; observedAt: string } };
  const item = (id: string, unit: Item['unit'], unitAmount: number, shown?: Item['shown']): Item => ({ id, unit, unitAmount, shown });
  const sorted = (items: Item[], sort: Parameters<typeof searchComparator>[1]) => {
    const priceOf = (entry: Item) => entry.shown;
    return sortPricedFirst(items, (entry) => Boolean(entry.shown), searchComparator(items.filter((entry) => entry.shown), sort, priceOf))
      .map((entry) => entry.id);
  };
  const items = [
    item('none', 'kg', 1),
    item('salt', 'kg', 0.5, { price: 0.29, observedAt: '2026-12-01' }),
    item('water', 'l', 1.5, { price: 0.29, regularPrice: 0.49, observedAt: '2026-12-08' }),
    item('flour', 'kg', 1, { price: 0.89, observedAt: '2026-12-05' }),
    item('juice', 'l', 1, { price: 1.49, regularPrice: 1.69, observedAt: '2026-11-20' }),
    item('cola', 'l', 1.25, { price: 1.29, observedAt: '2026-12-07' }),
  ];

  test('offers the same names as web and iPhone', () => {
    expect(SEARCH_SORTS.map((option) => option.label)).toEqual(['Empfohlen', 'Preis', 'Grundpreis', 'Rabatt', 'Neueste', 'Entfernung']);
  });

  test('Entfernung only with a location and loaded branches, otherwise Empfohlen', () => {
    expect(searchSorts(true).at(-1)?.label).toBe('Entfernung');
    expect(searchSorts(false).map((option) => option.key)).not.toContain('entfernung');
    expect(effectiveSort('entfernung', false)).toBe('empfohlen');
    expect(effectiveSort('entfernung', true)).toBe('entfernung');
    expect(effectiveSort('preis', false)).toBe('preis');
    // Ohne Filialen behält auch der Vergleich die Reihenfolge der Suche.
    expect(sorted(items, 'entfernung')).toEqual(sorted(items, 'empfohlen'));
  });

  test('Empfohlen keeps the search order, priced first', () => {
    expect(sorted(items, 'empfohlen')).toEqual(['salt', 'water', 'flour', 'juice', 'cola', 'none']);
  });

  test('Preis, Rabatt and Neueste use the shown price', () => {
    expect(sorted(items, 'preis')).toEqual(['salt', 'water', 'flour', 'cola', 'juice', 'none']);
    expect(sorted(items, 'rabatt')).toEqual(['water', 'juice', 'salt', 'flour', 'cola', 'none']);
    expect(sorted(items, 'neueste')).toEqual(['water', 'cola', 'flour', 'salt', 'juice', 'none']);
  });

  test('Grundpreis compares only within one unit, the largest group first', () => {
    // l: water 0,19 €/l, cola 1,03 €/l, juice 1,49 €/l; kg: salt 0,58 €/kg, flour 0,89 €/kg.
    expect(sorted(items, 'grundpreis')).toEqual(['water', 'cola', 'juice', 'salt', 'flour', 'none']);
  });
});

test('Eigenmarke: only brand type private_label; unknown, missing or foreign values do not count', () => {
  expect(isPrivateLabel({ brandType: 'private_label' })).toBe(true);
  expect(isPrivateLabel({ brandType: 'manufacturer' })).toBe(false);
  expect(isPrivateLabel({ brandType: 'unknown' })).toBe(false);
  expect(isPrivateLabel({})).toBe(false);
  // Artikel vor Preis, „unknown“ und Leeres zählen nicht.
  expect(knownBrandType('unknown', null, 'private_label', 'manufacturer')).toBe('private_label');
  expect(knownBrandType('manufacturer', 'private_label')).toBe('manufacturer');
  expect(knownBrandType('unknown', undefined, 'Eigenmarke')).toBeUndefined();
});

describe('Höchstens 14 Tage alt', () => {
  test('at most 14 calendar days before today count', () => {
    expect(isRecentObservation('2026-11-25', '2026-12-09')).toBe(true);
    expect(isRecentObservation('2026-11-24', '2026-12-09')).toBe(false);
    expect(isRecentObservation('2026-11-24T23:30:00+00:00', '2026-12-09')).toBe(true);
    expect(isRecentObservation('2026-12-09', '2026-12-09')).toBe(true);
    expect(isRecentObservation('kein Datum', '2026-12-09')).toBe(false);
    // Heute in deutscher Zeit: 23:30 UTC am 08.12. ist schon der 09.12.
    expect(todayInGermany(new Date('2026-12-08T23:30:00Z'))).toBe('2026-12-09');
  });

  test('older observations drop out before the shown price is chosen; unchanged articles stay the same object', () => {
    const price = (storeId: PriceObservation['storeId'], value: number, observedAt: string): PriceObservation =>
      ({ storeId, price: value, observedAt, source: 'TEST', demo: false });
    const base = { id: 'eggs', name: 'Eier', brand: '', categoryId: 'molkerei-eier', packageSize: '10 Stück', unitAmount: 10, unit: 'Stk', imageUrl: '', history: [] } as const;
    const mixed: Product = { ...base, prices: [price('rewe', 1.99, '2026-10-30'), price('edeka', 2.49, '2026-12-09')] };
    expect(withRecentPrices(mixed, '2026-12-09').prices.map((entry) => entry.storeId)).toEqual(['edeka']);
    const fresh: Product = { ...base, prices: [price('rewe', 1.99, '2026-12-01')] };
    expect(withRecentPrices(fresh, '2026-12-09')).toBe(fresh);
    expect(withRecentPrices(fresh, '2026-12-20').prices).toEqual([]);
  });
});

describe('Entfernung', () => {
  const branches: DistanceBranch[] = [
    { chainId: 'lidl', distanceKm: 1.2 },
    { chainId: 'rewe', distanceKm: 2.5 },
    { chainId: 'rewe', distanceKm: 0.8 },
    { chainId: 'netto', member: 'netto_md', distanceKm: 0.5 },
    { chainId: 'netto', member: 'netto_dansk', distanceKm: 3 },
    { chainId: 'netto', distanceKm: 0.2 },
  ];

  test('nearest branch of the same chain; Netto with a known company only its own branches', () => {
    expect(branchDistanceKm({ storeId: 'rewe' }, branches)).toBe(0.8);
    expect(branchDistanceKm({ storeId: 'netto', member: 'netto_dansk' }, branches)).toBe(3);
    expect(branchDistanceKm({ storeId: 'netto', member: 'netto_md' }, branches)).toBe(0.5);
    // „Netto“ ohne Zusatz: jede Netto-Filiale, auch eine ohne bekannten Händler.
    expect(branchDistanceKm({ storeId: 'netto' }, branches)).toBe(0.2);
    expect(branchDistanceKm({ storeId: 'edeka' }, branches)).toBeUndefined();
  });

  test('nearer first, equally near the cheaper one, without a matching branch behind, unpriced last', () => {
    type Item = Pick<Product, 'id' | 'unit' | 'unitAmount'> & { shown?: Pick<PriceObservation, 'price' | 'observedAt' | 'storeId' | 'member'> };
    const at = (id: string, shown?: Item['shown']): Item => ({ id, unit: 'kg', unitAmount: 1, shown });
    const items = [
      at('none'),
      at('edeka', { storeId: 'edeka', price: 0.5, observedAt: '2026-12-08' }),
      at('lidl', { storeId: 'lidl', price: 0.99, observedAt: '2026-12-08' }),
      at('rewe_dear', { storeId: 'rewe', price: 2, observedAt: '2026-12-08' }),
      at('rewe_cheap', { storeId: 'rewe', price: 0.99, observedAt: '2026-12-08' }),
      at('dansk', { storeId: 'netto', member: 'netto_dansk', price: 0.89, observedAt: '2026-12-08' }),
      at('kaufland', { storeId: 'kaufland', price: 0.3, observedAt: '2026-12-08' }),
    ];
    const compare = searchComparator(items.filter((entry) => entry.shown), 'entfernung', (entry) => entry.shown, branches);
    expect(sortPricedFirst(items, (entry) => Boolean(entry.shown), compare).map((entry) => entry.id))
      .toEqual(['rewe_cheap', 'rewe_dear', 'lidl', 'dansk', 'edeka', 'kaufland', 'none']);
  });
});

describe('gesetzte Filter als Chips und Zahl', () => {
  const filters = (patch: Partial<SearchFilters>): SearchFilters => ({ ...DEFAULT_SEARCH_FILTERS, ...patch });

  test('without filters there are no chips and „Filter“ has no number', () => {
    expect(activeFilterChips(DEFAULT_SEARCH_FILTERS)).toEqual([]);
    expect(filterCount(DEFAULT_SEARCH_FILTERS)).toBe(0);
  });

  test('every set filter is one chip in a fixed order, with the names of the sheet', () => {
    const all = filters({
      onlyBio: true, onlyPrivateLabel: true, onlyDeals: true, onlyBasics: true, onlyRecent: true,
      sort: 'preis', categoryId: 'molkerei-eier', storeIds: ['rewe'],
    });
    expect(activeFilterChips(all).map((chip) => chip.label)).toEqual([
      'Bio', 'Eigenmarke', 'Nur Angebote', 'Nur Basics', 'Höchstens 14 Tage alt',
      'Sortierung: Preis', 'Milch, Molkerei & Eier', 'Rewe',
    ]);
    expect(filterCount(all)).toBe(8);
  });

  test('the default sort of the page is no filter; others read „Sortierung: …“', () => {
    expect(activeFilterChips(filters({ sort: 'preis' }), { defaultSort: 'preis' })).toEqual([]);
    expect(activeFilterChips(filters({ sort: 'empfohlen' }), { defaultSort: 'preis' })).toEqual([{ key: 'sort', label: 'Sortierung: Empfohlen' }]);
    const offers = { sort: 'discount', categoryId: 'getraenke' };
    const labels = { defaultSort: 'newest', sortLabel: (key: string) => OFFER_SORTS.find((option) => option.key === key)?.label };
    expect(activeFilterChips(offers, labels).map((chip) => chip.label)).toEqual(['Sortierung: Höchster Rabatt', 'Getränke']);
  });

  test('markets read „Rewe“ or „3 Märkte“; with an own markets pill they neither show nor count', () => {
    expect(marketsLabel(undefined)).toBe('Alle Märkte');
    expect(marketsLabel(['rewe'])).toBe('Rewe');
    expect(marketsLabel(['rewe', 'lidl', 'aldi'])).toBe('3 Märkte');
    const three = filters({ storeIds: ['rewe', 'lidl', 'aldi'], onlyBio: true });
    expect(activeFilterChips(three).at(-1)).toEqual({ key: 'storeIds', label: '3 Märkte' });
    expect(filterCount(three)).toBe(2);
    expect(filterCount(three, { markets: false })).toBe(1);
  });

  test('„×“ resets one filter to the page default, „Alle löschen“ all chips but an own markets pill', () => {
    const set = filters({ onlyBio: true, sort: 'rabatt', storeIds: ['rewe'] });
    expect(withoutFilter(set, 'onlyBio', DEFAULT_SEARCH_FILTERS)).toEqual(filters({ sort: 'rabatt', storeIds: ['rewe'] }));
    expect(withoutFilters(set, DEFAULT_SEARCH_FILTERS)).toEqual(DEFAULT_SEARCH_FILTERS);
    expect(withoutFilters(set, DEFAULT_SEARCH_FILTERS, { markets: false })).toEqual(filters({ storeIds: ['rewe'] }));
  });

  test('offers sort by newest (default), highest discount or lowest price', () => {
    expect(DEFAULT_OFFER_SORT).toBe('newest');
    expect(OFFER_SORTS.map((option) => [option.key, option.label])).toEqual([
      ['newest', 'Neueste zuerst'], ['discount', 'Höchster Rabatt'], ['price', 'Niedrigster Preis'],
    ]);
  });
});
