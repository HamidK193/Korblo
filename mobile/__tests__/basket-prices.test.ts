import { renderHook, waitFor } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import {
  basicMarket, basicObservations, basicTypeProduct, cheapestOfferPerChain, isProductTypeId, offerPriceForItem, packageMatchesReference, resetBasicOffersCache, typeName, useBasicOffers,
  usesRealPrices, withBasicPrices, withoutDemoPrices,
} from '@/lib/basket-prices';
import type { BasicOffer } from '@/lib/basics';
import { planForList } from '@/lib/list-plan';
import { formatEuro, scopedToNearby, tripSummary } from '@/lib/pricing';
import { getChain } from '@/data/stores';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

function offer(overrides: Partial<BasicOffer>): BasicOffer {
  return {
    id: 'o1',
    basicType: 'milk_15',
    basicName: 'H-Milch 1,5 % · 1 l',
    productName: 'H-Milch 1,5 %',
    brandName: 'Milbona',
    retailerName: 'Lidl',
    price: 1.09,
    comparablePrice: 1.09,
    referenceAmount: 1000,
    referenceUnit: 'ml',
    packageLabel: '1 l',
    packageAmount: 1,
    packageUnit: 'l',
    observedAt: '2026-12-01',
    requiresApp: false,
    ...overrides,
  };
}

const milk: Product = {
  id: 'milk_15',
  name: 'H-Milch 1,5 %',
  brand: 'Weihenstephan',
  categoryId: 'molkerei-eier',
  packageSize: '1 l',
  unit: 'l',
  unitAmount: 1,
  prices: [{ storeId: 'lidl', price: 1.19, source: 'Prospekt', observedAt: '2026-10-02', demo: true }],
  imageUrl: '',
  history: [1.19],
};

describe('isProductTypeId', () => {
  test('accepts product type ids and rejects article ids', () => {
    expect(isProductTypeId('milk_15')).toBe(true);
    expect(isProductTypeId('bananas_1kg')).toBe(true);
    expect(isProductTypeId('cheese_slices_400')).toBe(true);
    expect(isProductTypeId('gtin_4056489013105')).toBe(false);
    expect(isProductTypeId('4056489013105')).toBe(false);
    expect(isProductTypeId('milk')).toBe(false);
  });
});

describe('cheapestOfferPerChain', () => {
  test('keeps the cheapest offer per chain by comparable price', () => {
    const best = cheapestOfferPerChain([
      offer({ id: 'lidl-a', comparablePrice: 1.19 }),
      offer({ id: 'lidl-b', comparablePrice: 0.99 }),
      offer({ id: 'rewe-a', retailerName: 'REWE', comparablePrice: 1.29 }),
    ]);
    expect(best.get('lidl')?.id).toBe('lidl-b');
    expect(best.get('rewe')?.id).toBe('rewe-a');
    expect(best.size).toBe(2);
  });

  test('maps retailer names onto chains and skips unknown retailers', () => {
    const best = cheapestOfferPerChain([
      offer({ id: 'sued', retailerName: 'ALDI SÜD' }),
      offer({ id: 'nord', retailerName: 'Aldi Nord' }),
      offer({ id: 'netto', retailerName: 'Netto Marken-Discount' }),
      offer({ id: 'shop', retailerName: 'Hofladen Beispiel' }),
    ]);
    expect(best.get('aldi')?.id).toBe('sued');
    expect(best.get('aldi_nord')?.id).toBe('nord');
    expect(best.get('netto:netto_md')?.id).toBe('netto');
    expect([...best.keys()].sort()).toEqual(['aldi', 'aldi_nord', 'netto:netto_md']);
  });

  test('Netto: one offer per company (for the radius per company), plain „Netto“ on its own', () => {
    const best = cheapestOfferPerChain([
      offer({ id: 'dansk', retailerName: 'Netto (Stavenhagen)', comparablePrice: 0.89 }),
      offer({ id: 'md', retailerName: 'Netto Marken-Discount', comparablePrice: 0.99 }),
      offer({ id: 'md-teuer', retailerName: 'Netto Marken-Discount', comparablePrice: 1.19 }),
      offer({ id: 'plain', retailerName: 'Netto', comparablePrice: 1.09 }),
    ]);
    expect(Object.fromEntries([...best].map(([key, item]) => [key, item.id])))
      .toEqual({ 'netto:netto_dansk': 'dansk', 'netto:netto_md': 'md', netto: 'plain' });
    const observations = basicObservations({ unit: 'kg', unitAmount: 1 }, [...best.values()]);
    expect(observations.map((item) => [item.storeId, item.member])).toEqual([
      ['netto', 'netto_dansk'], ['netto', 'netto_md'], ['netto', undefined],
    ]);
  });

  test('uses app-only prices only when the chain has nothing else, newer wins a tie', () => {
    const app = offer({ id: 'app', comparablePrice: 0.79, requiresApp: true, appName: 'Lidl Plus' });
    const normal = offer({ id: 'normal', comparablePrice: 1.09 });
    expect(cheapestOfferPerChain([app, normal]).get('lidl')?.id).toBe('normal');
    expect(cheapestOfferPerChain([app]).get('lidl')?.id).toBe('app');
    const older = offer({ id: 'older', observedAt: '2026-11-20' });
    const newer = offer({ id: 'newer', observedAt: '2026-12-03' });
    expect(cheapestOfferPerChain([older, newer]).get('lidl')?.id).toBe('newer');
  });
});

describe('offerPriceForItem', () => {
  test('same package size gives the package price', () => {
    expect(offerPriceForItem(offer({ price: 1.09, regularPrice: 1.29 }), { unit: 'l', unitAmount: 1 }))
      .toEqual({ price: 1.09, regularPrice: 1.29, converted: false });
    expect(offerPriceForItem(offer({ packageAmount: 1000, packageUnit: 'ml' }), { unit: 'l', unitAmount: 1 }).converted).toBe(false);
  });

  test('another package size is converted via the package amount', () => {
    // 500 g für 2,49 € auf 250 g Butter umgerechnet.
    const butter = offer({
      price: 2.49, regularPrice: 2.99, comparablePrice: 1.25, referenceAmount: 250, referenceUnit: 'g',
      packageAmount: 500, packageUnit: 'g', packageLabel: '500 g',
    });
    expect(offerPriceForItem(butter, { unit: 'kg', unitAmount: 0.25 })).toEqual({ price: 1.25, regularPrice: 1.5, converted: true, convertedTo: '250 g' });
    // 1,5 kg Bananen auf 1 kg.
    const bananas = offer({ price: 2.7, comparablePrice: 1.8, referenceAmount: 1000, referenceUnit: 'g', packageAmount: 1.5, packageUnit: 'kg' });
    expect(offerPriceForItem(bananas, { unit: 'kg', unitAmount: 1 }).price).toBe(1.8);
  });

  test('without a package amount the comparable price per reference amount is used', () => {
    const pasta = offer({ price: 0.99, comparablePrice: 0.99, referenceAmount: 500, referenceUnit: 'g', packageAmount: undefined, packageUnit: undefined });
    expect(offerPriceForItem(pasta, { unit: 'kg', unitAmount: 1 })).toEqual({ price: 1.98, regularPrice: undefined, converted: true, convertedTo: '1 kg' });
  });

  test('on the reference amount of the basic the price is comparable_price from the database', () => {
    // 1 kg Hähnchenbrust für 7,49 € im Basic für 400 g: 2,99 € aus comparable_price, nicht 7,49 × 0,4 = 3,00 €.
    const chicken = offer({ price: 7.49, comparablePrice: 2.99, referenceAmount: 400, referenceUnit: 'g', packageAmount: 1000, packageUnit: 'g', packageLabel: '1 kg' });
    expect(offerPriceForItem(chicken, { unit: 'kg', unitAmount: 0.4 })).toMatchObject({ price: 2.99, converted: true, convertedTo: '400 g' });
    const [observation] = basicObservations({ unit: 'kg', unitAmount: 0.4 }, [chicken]);
    expect(observation).toMatchObject({ price: 2.99, convertedTo: '400 g', offerName: `Milbona H-Milch 1,5 % (umgerechnet auf 400 g aus 1 kg für ${formatEuro(7.49)})` });
    expect(packageMatchesReference(chicken)).toBe(false);
    expect(packageMatchesReference({ ...chicken, packageAmount: 0.4, packageUnit: 'kg' })).toBe(true);
  });

  test('an item in another unit counts as the reference amount of the type', () => {
    // Artikel in Stück, Typ in Gramm: es gilt die Referenzmenge (hier 500 g).
    const pasta = offer({ price: 1.79, comparablePrice: 0.9, referenceAmount: 500, referenceUnit: 'g', packageAmount: 1000, packageUnit: 'g' });
    expect(offerPriceForItem(pasta, { unit: 'Stk', unitAmount: 1 }).price).toBe(0.9);
  });
});

describe('basicObservations and withBasicPrices', () => {
  test('one observation per chain naming the concrete article, without the source at the price', () => {
    const observations = basicObservations(milk, [
      offer({ id: 'lidl', comparablePrice: 1.09 }),
      offer({ id: 'rewe', retailerName: 'REWE', brandName: 'ja!', productName: 'H-Milch 1,5 %', price: 0.55, comparablePrice: 1.1, packageAmount: 500, packageUnit: 'ml', packageLabel: '500 ml' }),
      offer({ id: 'penny', retailerName: 'Penny', requiresApp: true, appName: 'Penny App' }),
    ]);
    const byStore = Object.fromEntries(observations.map((item) => [item.storeId, item]));
    expect(byStore.lidl).toMatchObject({ price: 1.09, demo: false, observedAt: '2026-12-01', offerName: 'Milbona H-Milch 1,5 %' });
    // Umgerechnet: die beobachtete Packung steht mit ihrem eigenen Preis da.
    expect(byStore.rewe).toMatchObject({ price: 1.1, offerName: `ja! H-Milch 1,5 % (umgerechnet auf 1 l aus 500 ml für ${formatEuro(0.55)})`, convertedTo: '1 l' });
    expect(byStore.penny.offerName).toBe('Milbona H-Milch 1,5 % (App-Preis)');
  });

  test('without offers the product stays as it is (fallback to the old logic)', () => {
    expect(withBasicPrices(milk, undefined)).toBe(milk);
    expect(withBasicPrices(milk, [])).toBe(milk);
    expect(withBasicPrices(milk, [offer({ retailerName: 'Hofladen Beispiel' })])).toBe(milk);
  });

  test('real prices replace demo prices and the demo brand is dropped', () => {
    const priced = withBasicPrices(milk, [offer({})]);
    expect(priced.brand).toBe('');
    expect(priced.prices).toHaveLength(1);
    expect(priced.prices[0]).toMatchObject({ storeId: 'lidl', price: 1.09, demo: false });
    expect(priced.prices.some((price) => price.demo)).toBe(false);
  });

  test('the list item takes the generic type name, so the offer never contradicts it', () => {
    // Früher: „Spaghetti N.5“ auf der Liste, im Markt aber „Barilla Maccheroni“.
    const pasta: Product = { ...milk, id: 'pasta_500', name: 'Spaghetti N.5', brand: 'Barilla' };
    const priced = withBasicPrices(pasta, [offer({ basicType: 'pasta_500', basicName: 'Nudeln Hartweizen · 500 g', productName: 'Maccheroni N°44', brandName: 'Barilla' })]);
    expect(priced.name).toBe('Nudeln Hartweizen');
    expect(priced.brand).toBe('');
    expect(priced.prices[0].offerName).toBe('Barilla Maccheroni N°44');
    expect(typeName('Bananen (je kg)')).toBe('Bananen');
    expect(typeName('')).toBeUndefined();
  });

  test('a basic type without its own standard product becomes a normal product with real prices', () => {
    const quark = basicTypeProduct({ basicType: 'quark_500', basicName: 'Speisequark · 500 g', referenceAmount: 500, referenceUnit: 'g' });
    expect(quark).toMatchObject({ id: 'quark_500', name: 'Speisequark', brand: '', categoryId: 'molkerei-eier', packageSize: '500 g', unit: 'kg', unitAmount: 0.5 });
    const priced = withBasicPrices(quark, [offer({ basicType: 'quark_500', basicName: 'Speisequark · 500 g', productName: 'Magerquark', brandName: 'Milbona', price: 0.79, comparablePrice: 0.79, referenceAmount: 500, referenceUnit: 'g', packageAmount: 500, packageUnit: 'g', packageLabel: '500 g' })]);
    expect(priced.prices[0]).toMatchObject({ storeId: 'lidl', price: 0.79, offerName: 'Milbona Magerquark' });
    expect(basicTypeProduct({ basicType: 'eggs_10', basicName: 'Eier · 10 Stück', referenceAmount: 10, referenceUnit: 'each' })).toMatchObject({ unit: 'Stk', unitAmount: 10, packageSize: '10 Stück' });
  });

  test('W12: every row belongs to one observation; the type drops data of a single article', () => {
    const butter: Product = {
      ...milk, id: 'butter_250', name: 'Irische Butter', brand: 'Kerrygold', gtin: '5011038133184', packageSize: '250 g', unit: 'kg', unitAmount: 0.25,
      productSourcePage: 'https://world.openfoodfacts.org/product/5011038133184',
      info: { ean: '5011038133184', labels: [], nutrition: { fat: 82 } },
    };
    const priced = withBasicPrices(butter, [
      offer({ id: 'a', basicType: 'butter_250', basicName: 'Butter · 250 g', productName: 'Deutsche Markenbutter', brandName: 'Milsani', retailerName: 'Aldi Süd', price: 1.98, comparablePrice: 0.99, referenceAmount: 250, referenceUnit: 'g', packageAmount: 500, packageUnit: 'g', packageLabel: '500 g', observedAt: '2026-12-03' }),
      offer({ id: 'b', basicType: 'butter_250', basicName: 'Butter · 250 g', productName: 'Butter', brandName: 'ja!', retailerName: 'REWE', price: 1.19, comparablePrice: 1.19, referenceAmount: 250, referenceUnit: 'g', packageAmount: 250, packageUnit: 'g', packageLabel: '250 g', observedAt: '2026-12-08' }),
    ]);
    expect(priced).toMatchObject({ name: 'Butter', brand: '', packageSize: '250 g', gtin: undefined, info: undefined, productSourcePage: undefined });
    const aldi = priced.prices.find((price) => price.storeId === 'aldi')!;
    // 0,99 € je 250 g aus 1,98 € je 500 g: Grundpreis, Packung, Preis und Datum derselben Beobachtung.
    expect(aldi).toMatchObject({ price: 0.99, observedAt: '2026-12-03', offerName: `Milsani Deutsche Markenbutter (umgerechnet auf 250 g aus 500 g für ${formatEuro(1.98)})` });
    expect(aldi.price / priced.unitAmount).toBeCloseTo(1.98 / 0.5);
    expect(priced.prices.find((price) => price.storeId === 'rewe')).toMatchObject({ price: 1.19, observedAt: '2026-12-08', offerName: 'ja! Butter' });
  });

  test('real observations of other chains are kept', () => {
    const observed: Product = {
      ...milk,
      prices: [
        { storeId: 'lidl', price: 1.15, source: 'Open Prices', observedAt: '2026-11-01', demo: false },
        { storeId: 'edeka', price: 1.39, source: 'Open Prices', observedAt: '2026-11-01', demo: false },
      ],
    };
    const priced = withBasicPrices(observed, [offer({})]);
    expect(priced.prices.map((price) => [price.storeId, price.price])).toEqual([['lidl', 1.09], ['edeka', 1.39]]);
  });
});

describe('useBasicOffers', () => {
  beforeEach(() => resetBasicOffersCache());

  test('reports loading until the offers arrive and then hands them out (the list never keeps demo prices)', async () => {
    let resolve: (offers: BasicOffer[]) => void = () => undefined;
    const load = jest.fn(() => new Promise<BasicOffer[]>((done) => { resolve = done; }));
    const { result } = await renderHook(() => useBasicOffers(['milk_15', 'gtin_123'], 'k1', load));
    expect(result.current.loading).toBe(true);
    expect(result.current('milk_15')).toBeUndefined();
    resolve([offer({})]);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current('milk_15')).toHaveLength(1);
    // Nur Produkttypen werden geladen, keine Barcodes.
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('a failed load counts as loaded (no endless spinner) and is retried later', async () => {
    const load = jest.fn(async () => { throw new Error('offline'); });
    const { result } = await renderHook(() => useBasicOffers(['butter_250'], 'k2', load));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current('butter_250')).toEqual([]);
    const now = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(now + 31_000);
    const second = jest.fn(async () => [offer({ basicType: 'butter_250' })]);
    const { result: again } = await renderHook(() => useBasicOffers(['butter_250'], 'k2', second));
    await waitFor(() => expect(again.current('butter_250')).toHaveLength(1));
    spy.mockRestore();
  });
});

// Liste mit echter Milch (Basics, Lidl und Aldi Süd) und Butter nur mit Demo-Preisen.
describe('demo prices next to real prices', () => {
  const butter: Product = {
    id: 'butter_250',
    name: 'Deutsche Markenbutter',
    brand: 'Kerrygold',
    categoryId: 'molkerei-eier',
    packageSize: '250 g',
    unit: 'kg',
    unitAmount: 0.25,
    prices: [
      { storeId: 'lidl', price: 1.79, source: 'Prospekt', observedAt: '2026-10-02', demo: true },
      { storeId: 'aldi', price: 1.69, source: 'Prospekt', observedAt: '2026-10-02', demo: true },
    ],
    imageUrl: '',
    history: [1.79],
  };
  const realMilk = withBasicPrices(milk, [
    offer({ id: 'lidl', price: 1.09, comparablePrice: 1.09, observedAt: '2026-12-08' }),
    offer({ id: 'aldi', retailerName: 'Aldi Süd', price: 0.99, comparablePrice: 0.99, observedAt: '2026-12-08' }),
  ]);
  const lines = [{ productId: 'milk_15', quantity: 2 }, { productId: 'butter_250', quantity: 1 }];

  test('real prices in the list or loaded price data mean real mode; only demo data keeps demo mode', () => {
    expect(usesRealPrices('demo', [realMilk, butter])).toBe(true);
    expect(usesRealPrices('offline', [realMilk])).toBe(true);
    expect(usesRealPrices('live', [butter])).toBe(true);
    expect(usesRealPrices('cached', [butter])).toBe(true);
    expect(usesRealPrices('demo', [milk, butter])).toBe(false);
    expect(usesRealPrices('offline', [milk, butter])).toBe(false);
  });

  test('withoutDemoPrices drops only demo observations and keeps objects stable', () => {
    expect(withoutDemoPrices(realMilk)).toBe(realMilk);
    const stripped = withoutDemoPrices(butter);
    expect(stripped.prices).toEqual([]);
    expect(withoutDemoPrices(butter)).toBe(stripped);
    const mixed: Product = { ...butter, prices: [...butter.prices, { storeId: 'rewe', price: 2.19, source: 'Open Prices', observedAt: '2026-12-07', demo: false }] };
    expect(withoutDemoPrices(mixed).prices).toEqual([{ storeId: 'rewe', price: 2.19, source: 'Open Prices', observedAt: '2026-12-07', demo: false }]);
  });

  test('with real prices, demo prices never feed the total, the recommended market or the savings', () => {
    const products = [realMilk, butter].map(withoutDemoPrices);
    const plan = planForList(lines, products, ['lidl', 'aldi']);
    expect(plan).toBeDefined();
    if (!plan) return;
    // Butter hat nur Demo-Preise: „kein Preis“, wie jeder fehlende Artikel.
    expect(plan.missingProductIds).toEqual(['butter_250']);
    expect(plan.complete).toBe(false);
    expect(plan.storeIds).toEqual(['aldi']);
    expect(plan.total).toBe(1.98);
    expect(plan.completeMarkets).toEqual([]);
    expect(plan.items.some((item) => item.observation?.demo || item.elsewhere?.demo)).toBe(false);
    expect(plan.items.find((item) => item.productId === 'butter_250')).toMatchObject({ observation: undefined, lineTotal: undefined, elsewhere: undefined });
    // „Gespart“ beim fertigen Einkauf: nur echte Preise im Vergleich (Milch: Ø 1,04 € statt 0,99 €).
    const trip = tripSummary(lines, products, 'aldi', ['lidl', 'aldi']);
    expect(trip.total).toBeCloseTo(1.98);
    expect(trip.unpricedCount).toBe(1);
    expect(trip.estimatedSaving).toBeCloseTo(0.1);
  });

  test('pure demo mode (no real data) still calculates with demo prices', () => {
    const plan = planForList(lines, [milk, butter], ['lidl']);
    expect(plan?.complete).toBe(true);
    expect(plan?.total).toBe(4.17);
    expect(plan?.items.every((item) => item.observation?.demo)).toBe(true);
  });
});

// Datenseite 14.12.2026: public_basic_prices.chain_name nennt die Kette, „Netto“ für beide Netto-Händler.
describe('chain_name', () => {
  const offers = [
    offer({ id: 'lidl', chainName: 'Lidl', retailerId: 'lidl', price: 1.09, comparablePrice: 1.09, observedAt: '2026-12-10' }),
    offer({ id: 'rewe', retailerName: 'REWE Markt GmbH', chainName: 'Rewe', retailerId: 'rewe', price: 1.19, comparablePrice: 1.19 }),
    offer({ id: 'netto-md', retailerName: 'Netto', chainName: 'Netto', retailerId: 'netto_md', price: 0.99, comparablePrice: 0.99, observedAt: '2026-12-11' }),
    offer({ id: 'netto-dansk', retailerName: 'Netto (Stavenhagen)', chainName: 'Netto', retailerId: 'netto_dansk', price: 0.95, comparablePrice: 0.95, observedAt: '2026-12-12' }),
    offer({ id: 'aldi', retailerName: 'ALDI SÜD', chainName: 'Aldi Süd', retailerId: 'aldi_sued', price: 1.05, comparablePrice: 1.05 }),
  ];
  const product = basicTypeProduct({ basicType: 'milk_15', basicName: 'H-Milch 1,5 % · 1 l', referenceAmount: 1000, referenceUnit: 'ml' });

  test('a Basic with several chains shows each chain once, Netto once with its cheapest price and that date', () => {
    const prices = scopedToNearby(withBasicPrices(product, offers), null).prices;
    expect(prices.map((price) => getChain(price.storeId).name).sort()).toEqual(['Aldi Süd', 'Lidl', 'Netto', 'Rewe']);
    expect(prices.find((price) => price.storeId === 'netto')).toMatchObject({ price: 0.95, observedAt: '2026-12-12', member: 'netto_dansk' });
  });

  test('with a location only the Netto company with a branch nearby counts, still once', () => {
    const nearby = new Set(['lidl', 'netto', 'netto:netto_md']);
    const prices = scopedToNearby(withBasicPrices(product, offers), nearby).prices.filter((price) => price.storeId === 'netto');
    expect(prices).toHaveLength(1);
    expect(prices[0]).toMatchObject({ price: 0.99, member: 'netto_md' });
  });

  test('chain_name decides the chain, the retailer name is the fallback', () => {
    expect(basicMarket({ retailerName: 'Markt 123', chainName: 'Rewe' })).toEqual({ chainId: 'rewe' });
    expect(basicMarket({ retailerName: 'Netto', chainName: 'Netto', retailerId: 'netto_dansk' })).toEqual({ chainId: 'netto', member: 'netto_dansk' });
    expect(basicMarket({ retailerName: 'Netto Marken-Discount' })).toEqual({ chainId: 'netto', member: 'netto_md' });
    expect(basicMarket({ retailerName: 'dm-drogerie markt', chainName: 'dm' })).toBeUndefined();
    expect(basicMarket({ retailerName: 'Hofladen Beispiel' })).toBeUndefined();
  });

  test('the names shown for the eight chains are the chain_name values', () => {
    const names = ['Lidl', 'Netto', 'Rewe', 'Edeka', 'Aldi Nord', 'Aldi Süd', 'Kaufland', 'Penny'];
    expect(names.map((name) => getChain(basicMarket({ retailerName: '', chainName: name })!.chainId).name)).toEqual(names);
  });
});
