import { infoFromOff, loadRealProducts, type PriceRow } from '@/lib/prices';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

// Abfrage wie supabase-js: jede Methode gibt dieselbe Abfrage zurück, `returns` liefert die Zeilen.
function query(data: unknown[]) {
  const builder: Record<string, jest.Mock> = {};
  for (const method of ['select', 'order', 'limit', 'gt', 'in', 'abortSignal']) builder[method] = jest.fn(() => builder);
  builder.returns = jest.fn(async () => ({ data, error: null }));
  return builder;
}

const row = (changes: Partial<PriceRow>): PriceRow => ({
  id: 'p1', product_id: 'butter', comparison_key: null, article_id: 'a1', article_name: 'Butter', brand_name: 'Milbona',
  brand_type: null, package: { unit: 'g', total: '250', original: '250 g' }, retailer_name: 'Lidl', price: 1.39,
  regular_price: null, observed_at: '2026-12-08T10:00:00+00:00', valid_until: null, offer_type: 'regular', source: 'TEST',
  source_url: null, location_label: null, ...changes,
});

test('loads the brand type with the prices (no extra request) and dates prices by the German calendar day', async () => {
  const prices = query([
    row({ id: 'p1', article_id: 'a1', brand_type: 'unknown', observed_at: '2026-11-24T23:30:00.123456+00:00' }),
    row({ id: 'p2', article_id: 'a1', brand_type: 'private_label', retailer_name: 'Rewe', price: 1.49 }),
    row({ id: 'p3', article_id: 'a2', brand_name: 'Kerrygold', brand_type: 'manufacturer' }),
    row({ id: 'p4', article_id: 'a3', brand_name: 'Landliebe', brand_type: null }),
  ]);
  // Der Artikel geht vor: a2 ist laut Katalog eine Eigenmarke, obwohl der Preis „manufacturer“ sagt.
  const articles = query([{ article_id: 'a2', product_id: 'butter', gtin: null, name: 'Butter', brand_name: 'Kerrygold', brand_type: 'private_label', category: null, package_size: '250 g', image_url: null, image_thumb_url: null, image_source_url: null, image_license: null, image_attribution: null, source_url: null, labels_tags: [] }]);
  const off = query([]);
  (supabase!.from as jest.Mock).mockImplementation((table: string) =>
    ({ current_price_observations: prices, public_catalog_articles: articles, off_products: off })[table]);

  const products = await loadRealProducts();

  expect(prices.select.mock.calls[0][0].split(',')).toContain('brand_type');
  // Keine Abfrage nur für die Markenart (ohne Barcode auch keine an off_products).
  expect((supabase!.from as jest.Mock).mock.calls.map(([table]) => table)).toEqual(['current_price_observations', 'public_catalog_articles']);
  expect(Object.fromEntries(products.map((product) => [product.id, product.brandType]))).toEqual({
    a1: 'private_label', a2: 'private_label', a3: undefined,
  });
  // 23:30 UTC am 24.11. ist in Deutschland schon der 25.11.
  expect(products.find((product) => product.id === 'a1')!.prices.find((price) => price.storeId === 'lidl')!.observedAt).toBe('2026-11-25');
});

test('catalog blocks of 150 run at most 4 at a time and ask only for the columns the mapping reads', async () => {
  const prices = query(Array.from({ length: 900 }, (_, index) => row({ id: `p${String(index).padStart(4, '0')}`, article_id: `a${index}` })));
  let active = 0;
  let peak = 0;
  const selects: string[] = [];
  const catalogQuery = () => {
    const builder: Record<string, jest.Mock> = {};
    for (const method of ['in', 'abortSignal']) builder[method] = jest.fn(() => builder);
    builder.select = jest.fn((columns: string) => {
      selects.push(columns);
      return builder;
    });
    builder.returns = jest.fn(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return { data: [], error: null };
    });
    return builder;
  };
  (supabase!.from as jest.Mock).mockImplementation((table: string) =>
    (table === 'public_catalog_articles' ? catalogQuery() : table === 'current_price_observations' ? prices : query([])));

  const products = await loadRealProducts();

  expect(products).toHaveLength(900);
  expect(selects).toHaveLength(6);
  expect(peak).toBe(4);
  const columns = selects[0].split(',');
  expect(columns).not.toContain('*');
  expect(columns).toEqual(expect.arrayContaining([
    'article_id', 'gtin', 'name', 'brand_name', 'brand_type', 'category', 'extra_categories', 'package_size',
    'image_url', 'image_thumb_url', 'image_source_url', 'image_license', 'image_attribution', 'image_ai', 'source_url', 'labels_tags',
  ]));
  // Die teure Unterabfrage „has_price“ braucht es hier nicht: diese Artikel haben einen Preis.
  expect(columns).not.toContain('has_price');
});

// Produktdaten aus Open Beauty Facts oder Open Pet Food Facts nennen ihre eigene Quelle (16.12.2026).
test('product details name the Open Facts database they came from', () => {
  const base = { gtin: '4084500979208', nutriscore_grade: null, nutriments: null, labels_tags: null };
  expect(infoFromOff({ ...base, source_url: 'https://world.openbeautyfacts.org/product/4084500979208' }).source)
    .toBe('Produktdaten: Open Beauty Facts (ODbL)');
  expect(infoFromOff({ ...base, source_url: 'https://world.openpetfoodfacts.org/product/4084500979208' }).source)
    .toBe('Produktdaten: Open Pet Food Facts (ODbL)');
  expect(infoFromOff(base).source).toBe('Produktdaten: Open Food Facts (ODbL)');
});
