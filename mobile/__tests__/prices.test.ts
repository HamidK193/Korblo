import { loadRealProducts, type PriceRow } from '@/lib/prices';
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
