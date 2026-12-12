import {
  calendarDay, cheapestOfferPerRetailer, clearBasicsCache, formatComparablePrice, formatReferenceAmount, isBasicTypeId, loadAllBasicOffers,
  loadBasicOffers, loadBasicSummaries, marketCountLabel, searchBasics, type BasicOffer, type BasicPriceRow,
} from '@/lib/basics';
import { formatEuro } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

function view(result: unknown) {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    abortSignal: jest.fn().mockReturnThis(),
    returns: jest.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result))),
  };
  (supabase!.from as jest.Mock).mockReturnValue(query);
  return query;
}

const priceRow: BasicPriceRow = {
  basic_type: 'butter_250',
  basic_name: 'Butter · 250 g',
  reference_amount: '250',
  reference_unit: 'g',
  comparable_price: '1.99',
  observation_id: 'obs-1',
  article_id: '00000000-0000-0000-0000-000000000001',
  product_name: 'Deutsche Markenbutter',
  brand_name: 'Milbona',
  retailer_name: 'Lidl',
  retailer_id: 'lidl',
  price: '1.99',
  unit_price: '7.96',
  unit: 'kg',
  package: { original: '250 g', total: '250', unit: 'g' },
  observed_at: '2026-12-06T12:00:00Z',
  valid_until: '2026-12-12',
  offer_type: 'sale',
  regular_price: '2.39',
  requires_app: false,
  app_name: null,
};

function offer(overrides: Partial<BasicOffer> & Pick<BasicOffer, 'id' | 'retailerName' | 'comparablePrice'>): BasicOffer {
  return {
    basicType: 'butter_250',
    basicName: 'Butter · 250 g',
    productName: 'Butter',
    retailerKey: overrides.retailerName.toLowerCase(),
    price: overrides.comparablePrice,
    referenceAmount: 250,
    referenceUnit: 'g',
    observedAt: '2026-12-06',
    requiresApp: false,
    ...overrides,
  };
}

beforeEach(() => {
  (supabase!.from as jest.Mock).mockReset();
  clearBasicsCache();
});

test('the summary is read in position order and numeric text becomes numbers', async () => {
  const query = view({
    error: null,
    data: [
      { basic_type: 'milk_35', basic_name: 'Milch 3,5 % · 1 l', position: 0, reference_amount: '1000', reference_unit: 'ml',
        offer_count: 12, retailer_count: '4', min_comparable_price: '0.99', newest_observed_at: '2026-12-05T12:00:00Z' },
      { basic_type: 'broken', basic_name: 'Ohne Preis', position: 1, reference_amount: 1, reference_unit: 'each',
        offer_count: 0, retailer_count: 0, min_comparable_price: null, newest_observed_at: null },
    ],
  });
  const signal = new AbortController().signal;
  expect(await loadBasicSummaries(signal)).toEqual([{
    id: 'milk_35', name: 'Milch 3,5 % · 1 l', referenceAmount: 1000, referenceUnit: 'ml',
    offerCount: 12, retailerCount: 4, minComparablePrice: 0.99, newestObservedAt: '2026-12-05',
  }]);
  expect(supabase!.from).toHaveBeenCalledWith('public_basic_summary');
  expect(query.select).toHaveBeenCalledWith('*');
  expect(query.order).toHaveBeenCalledWith('position');
  // Die gemeinsame Abfrage hat ihr eigenes Signal (Zeitlimit); das des Aufrufers beendet nur sein Warten.
  expect(query.abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(query.abortSignal).not.toHaveBeenCalledWith(signal);
});

const summaryRow = { basic_type: 'milk_35', basic_name: 'Milch 3,5 % · 1 l', position: 0, reference_amount: '1000', reference_unit: 'ml',
  offer_count: 12, retailer_count: '4', min_comparable_price: '0.99', newest_observed_at: '2026-12-05T12:00:00Z' };

// Antwort, die erst auf Zuruf kommt (zwei Aufrufer gleichzeitig).
function pendingView() {
  let answer: (value: unknown) => void = () => undefined;
  const query = view(undefined);
  query.returns.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
  return { query, answer: (value: unknown) => answer(value) };
}

describe('gemeinsamer Zwischenspeicher', () => {
  test('two callers at the same time share one request, later callers get the stored result', async () => {
    const { answer } = pendingView();
    const first = loadBasicSummaries();
    const second = loadBasicSummaries(new AbortController().signal);
    answer({ error: null, data: [summaryRow] });
    expect(await first).toHaveLength(1);
    expect(await second).toBe(await first);
    expect(await loadBasicSummaries()).toBe(await first);
    expect(supabase!.from).toHaveBeenCalledTimes(1);
  });

  test('a caller that aborts stops only its own waiting; the other caller still gets the data', async () => {
    const { answer } = pendingView();
    const controller = new AbortController();
    const aborted = loadBasicSummaries(controller.signal);
    const other = loadBasicSummaries();
    controller.abort();
    await expect(aborted).resolves.toEqual([]);
    answer({ error: null, data: [summaryRow] });
    await expect(other).resolves.toEqual([expect.objectContaining({ id: 'milk_35' })]);
    expect(supabase!.from).toHaveBeenCalledTimes(1);
  });

  test('a failure is not stored: the next call asks again', async () => {
    view({ data: null, error: { message: 'offline' } });
    await expect(loadBasicSummaries()).resolves.toEqual([]);
    view({ error: null, data: [summaryRow] });
    await expect(loadBasicSummaries()).resolves.toHaveLength(1);
    expect(supabase!.from).toHaveBeenCalledTimes(2);
  });

  test('all offers are shared per set of types (order does not matter) and cleared by clearBasicsCache', async () => {
    const query = view({ error: null, data: [priceRow] });
    const [first, second] = await Promise.all([
      loadAllBasicOffers(['butter_250', 'milk_35']),
      loadAllBasicOffers(['milk_35', 'butter_250']),
    ]);
    expect(first).toBe(second);
    expect(first?.butter_250).toHaveLength(1);
    expect(first?.milk_35).toEqual([]);
    expect(query.in).toHaveBeenCalledTimes(1);
    clearBasicsCache();
    await loadAllBasicOffers(['butter_250', 'milk_35']);
    expect(query.in).toHaveBeenCalledTimes(2);
  });
});

test('offers are filtered by type, ordered by comparable price and mapped without the source', async () => {
  const query = view({ error: null, data: [{ ...priceRow, source: 'Testquelle', source_url: 'https://example.org' }] });
  const [mapped] = await loadBasicOffers('butter_250');
  expect(supabase!.from).toHaveBeenCalledWith('public_basic_prices');
  expect(query.eq).toHaveBeenCalledWith('basic_type', 'butter_250');
  expect(query.order).toHaveBeenCalledWith('comparable_price');
  expect(mapped).toEqual({
    id: 'obs-1', basicType: 'butter_250', basicName: 'Butter · 250 g', articleId: priceRow.article_id,
    productName: 'Deutsche Markenbutter', brandName: 'Milbona', retailerName: 'Lidl', retailerKey: 'lidl',
    price: 1.99, comparablePrice: 1.99, referenceAmount: 250, referenceUnit: 'g', packageLabel: '250 g',
    packageAmount: 250, packageUnit: 'g', observedAt: '2026-12-06', validUntil: '2026-12-12', regularPrice: 2.39, requiresApp: false, appName: undefined, isOffer: true,
  });
  expect(JSON.stringify(mapped)).not.toContain('Testquelle');
});

test('a regular price at or below the price is dropped and app discounts are flagged', async () => {
  view({ error: null, data: [
    { ...priceRow, regular_price: '1.99', offer_type: 'app_discount', requires_app: null, app_name: ' Lidl Plus ' },
    { ...priceRow, observation_id: 'obs-2', price: null },
    { ...priceRow, observation_id: 'obs-3', retailer_name: '  ' },
  ] });
  const offers = await loadBasicOffers('butter_250');
  expect(offers).toHaveLength(1);
  expect(offers[0]).toMatchObject({ regularPrice: undefined, requiresApp: true, appName: 'Lidl Plus' });
});

test.each([
  ['a query error', { data: null, error: { message: 'relation "public_basic_prices" does not exist' } }],
  ['a thrown network error', new Error('offline')],
  ['an unexpected payload', { data: { not: 'a list' }, error: null }],
])('%s yields an empty list instead of a crash', async (_name, result) => {
  view(result);
  await expect(loadBasicSummaries()).resolves.toEqual([]);
  view(result);
  await expect(loadBasicOffers('butter_250')).resolves.toEqual([]);
});

test('without a type nothing is requested', async () => {
  expect(await loadBasicOffers('')).toEqual([]);
  expect(supabase!.from).not.toHaveBeenCalled();
});

test('the cheapest offer per chain wins and chains are sorted by comparable price', () => {
  const result = cheapestOfferPerRetailer([
    offer({ id: 'rewe-a', retailerName: 'Rewe', comparablePrice: 2.49 }),
    offer({ id: 'lidl-app', retailerName: 'Lidl', comparablePrice: 1.79, requiresApp: true }),
    offer({ id: 'lidl-old', retailerName: 'Lidl', comparablePrice: 1.79, observedAt: '2026-12-01' }),
    offer({ id: 'lidl-new', retailerName: 'Lidl', comparablePrice: 1.79, observedAt: '2026-12-05' }),
    offer({ id: 'rewe-b', retailerName: 'Rewe', comparablePrice: 2.19 }),
    offer({ id: 'aldi', retailerName: 'Aldi Süd', comparablePrice: 1.99 }),
  ]);
  expect(result.map((item) => item.id)).toEqual(['lidl-new', 'aldi', 'rewe-b']);
});

test('comparable prices read like „1,98 € je 500 g“', () => {
  expect(formatComparablePrice(1.98, 500, 'g')).toBe(`${formatEuro(1.98)} je 500 g`);
  expect(formatComparablePrice(0.99, 1000, 'ml')).toBe(`${formatEuro(0.99)} je 1 l`);
  expect(formatComparablePrice(2.49, 10, 'each')).toBe(`${formatEuro(2.49)} je 10 Stück`);
  expect(formatReferenceAmount(1000, 'g')).toBe('1 kg');
  expect(formatReferenceAmount(1500, 'ml')).toBe('1,5 l');
  expect(formatReferenceAmount(250, 'ml')).toBe('250 ml');
  expect(formatReferenceAmount(1, 'each')).toBe('1 Stück');
  expect(marketCountLabel(1)).toBe('1 Markt');
  expect(marketCountLabel(4)).toBe('4 Märkte');
});

test('dates stay calendar days and invalid timestamps are rejected', () => {
  expect(calendarDay('2026-12-12')).toBe('2026-12-12');
  expect(calendarDay('2026-12-06T12:00:00Z')).toBe('2026-12-06');
  expect(calendarDay('kein Datum')).toBeUndefined();
});

describe('„Nur Basics“ in der Suche', () => {
  const basics = [
    { id: 'water_15l', name: 'Mineralwasser still · 1,5 l' },
    { id: 'water_sparkling_15l', name: 'Mineralwasser mit Kohlensäure · 1,5 l' },
    { id: 'butter_250', name: 'Butter · 250 g' },
    { id: 'shampoo_300', name: 'Shampoo (je 300 ml)' },
  ];

  test('findet Typen über alle Wörter im Namen, ohne Suchwort alle', () => {
    expect(searchBasics(basics, '').map((basic) => basic.id)).toEqual(basics.map((basic) => basic.id));
    expect(searchBasics(basics, 'wasser').map((basic) => basic.id)).toEqual(['water_15l', 'water_sparkling_15l']);
    expect(searchBasics(basics, 'Wasser STILL').map((basic) => basic.id)).toEqual(['water_15l']);
    expect(searchBasics(basics, 'Kohlensäure').map((basic) => basic.id)).toEqual(['water_sparkling_15l']);
    expect(searchBasics(basics, 'Käse')).toEqual([]);
  });

  test('grenzt nach Kategorie ein', () => {
    expect(searchBasics(basics, '', 'getraenke').map((basic) => basic.id)).toEqual(['water_15l', 'water_sparkling_15l']);
    expect(searchBasics(basics, '', 'drogerie-haushalt').map((basic) => basic.id)).toEqual(['shampoo_300']);
  });

  test('erkennt Produkttyp-IDs, aber keine Artikel', () => {
    expect(isBasicTypeId('water_15l')).toBe(true);
    expect(isBasicTypeId('dishwasher_tabs_40')).toBe(true);
    expect(isBasicTypeId('gtin_4001234567890')).toBe(false);
    expect(isBasicTypeId('baking_powder')).toBe(false);
    expect(isBasicTypeId('toString')).toBe(false);
  });
});

