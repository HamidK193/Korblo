import { catalogProduct, mergeCatalogItems, type CatalogRow } from '@/lib/catalog';
import { comparableBasic, hasAnyPrice, lowestBasicOffers, pricedFirst, sortPricedFirst, withPriceOnly } from '@/lib/unpriced';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const water = { id: 'water_15l', name: 'Mineralwasser still · 1,5 l', referenceAmount: 1500, referenceUnit: 'ml', minComparablePrice: 0.19 };
const butter = { id: 'butter_250', name: 'Butter · 250 g', referenceAmount: 250, referenceUnit: 'g', minComparablePrice: 1.99 };

test('priced items come first, unpriced keep the catalog order', () => {
  const items = [{ name: 'A' }, { name: 'B', price: 3 }, { name: 'C' }, { name: 'D', price: 1 }];
  expect(pricedFirst(items, (item) => 'price' in item).map((item) => item.name)).toEqual(['B', 'D', 'A', 'C']);
  expect(sortPricedFirst(items, (item) => 'price' in item, (a, b) => (a.price ?? 0) - (b.price ?? 0)).map((item) => item.name))
    .toEqual(['D', 'B', 'A', 'C']);
  expect(items.map((item) => item.name)).toEqual(['A', 'B', 'C', 'D']);
});

test('comparable line names the basics type with its cheapest comparable price and that date', () => {
  const lowest = { water_15l: { price: 0.19, observedAt: '2026-12-03' } };
  const line = comparableBasic('water_15l', [butter, water], lowest);
  expect(line?.basicId).toBe('water_15l');
  expect(line?.text.replace(/\s/g, ' ')).toBe('Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l');
  expect(line?.observedAt).toBe('2026-12-03');
  expect(comparableBasic(undefined, [water], lowest)).toBeUndefined();
  expect(comparableBasic('water_sparkling_15l', [water], lowest)).toBeUndefined();
  // Ohne datierte Beobachtung kein Vergleichspreis.
  expect(comparableBasic('water_15l', [water], {})).toBeUndefined();
});

test('lowest basics offer: price and date of the cheapest row, the newer one on a tie', () => {
  const result = lowestBasicOffers({
    water_15l: [
      { comparablePrice: 0.25, observedAt: '2026-12-08' },
      { comparablePrice: 0.19, observedAt: '2026-11-30' },
      { comparablePrice: 0.22, observedAt: '2026-12-05' },
    ],
    butter_250: [
      { comparablePrice: 1.99, observedAt: '2026-12-01' },
      { comparablePrice: 1.99, observedAt: '2026-12-04' },
    ],
    milk_1l: [],
  });
  expect(result).toEqual({
    water_15l: { price: 0.19, observedAt: '2026-11-30' },
    butter_250: { price: 1.99, observedAt: '2026-12-04' },
  });
});

test('a comparable price from another package says „umgerechnet auf“ instead of „je“', () => {
  const chicken = { id: 'chicken_breast_400', name: 'Hähnchenbrustfilet · 400 g', referenceAmount: 400, referenceUnit: 'g', minComparablePrice: 2.8 };
  const lowest = lowestBasicOffers({
    chicken_breast_400: [{ comparablePrice: 2.8, observedAt: '2026-12-10', referenceAmount: 400, referenceUnit: 'g', packageAmount: 1000, packageUnit: 'g' }],
    butter_250: [{ comparablePrice: 1.19, observedAt: '2026-12-10', referenceAmount: 250, referenceUnit: 'g', packageAmount: 250, packageUnit: 'g' }],
  });
  expect(lowest.chicken_breast_400).toEqual({ price: 2.8, observedAt: '2026-12-10', converted: true });
  expect(lowest.butter_250).toEqual({ price: 1.19, observedAt: '2026-12-10' });
  expect(comparableBasic('chicken_breast_400', [chicken], lowest)?.text.replace(/\s/g, ' '))
    .toBe('Vergleichbar: Hähnchenbrustfilet ab 2,80 €, umgerechnet auf 400 g');
  expect(comparableBasic('butter_250', [butter], lowest)?.text.replace(/\s/g, ' ')).toBe('Vergleichbar: Butter ab 1,19 € je 250 g');
});

test('catalog pages merge without duplicates and keep the first position', () => {
  const merged = mergeCatalogItems(
    [{ id: 'a', v: 1 }, { id: 'b', v: 1 }],
    [{ id: 'b', v: 2 }, { id: 'c', v: 1 }, { id: 'c', v: 3 }],
  );
  expect(merged).toEqual([{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'c', v: 3 }]);
});

test('catalog rows carry basic_type and has_price', () => {
  const row: CatalogRow = {
    article_id: '00000000-0000-0000-0000-000000000001', product_id: 'gtin_4000000000001', gtin: '4000000000001',
    name: 'Saskia Mineralwasser still', brand_name: 'Saskia', category: 'Getränke', package_size: '1,5 l',
    image_url: null, image_thumb_url: null, image_source_url: null, image_license: null, image_attribution: null,
    source_url: null, labels_tags: null, basic_type: 'water_15l', has_price: false,
  };
  expect(catalogProduct(row)).toMatchObject({ basicType: 'water_15l', hasPrice: false });
  const older = catalogProduct({ ...row, basic_type: undefined, has_price: undefined });
  expect(older.basicType).toBeUndefined();
  expect(older.hasPrice).toBeUndefined();
});

// Betreiberentscheidung 14.12.2026: Listen zeigen nur Artikel mit Preis (geladene Beobachtung oder has_price).
test('only articles with a loaded price or has_price count as priced, in their order', () => {
  const items = [
    { id: 'catalog-unpriced', prices: [], hasPrice: false },
    { id: 'loaded', prices: [{ price: 1 }] },
    { id: 'older-row', prices: [] },
    { id: 'catalog-priced', prices: [], hasPrice: true },
  ];
  expect(items.map(hasAnyPrice)).toEqual([false, true, false, true]);
  expect(withPriceOnly(items).map((item) => item.id)).toEqual(['loaded', 'catalog-priced']);
});
