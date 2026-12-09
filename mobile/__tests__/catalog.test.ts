import { catalogProduct, hydrateCatalogProducts, loadCatalogPage, searchCatalog, type CatalogCursor, type CatalogRow } from '@/lib/catalog';
import { groupByMarket } from '@/lib/search-results';
import { supabase } from '@/lib/supabase';
import { catalogProducts, getProduct, products, type Product } from '@/data/products';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
const row = (index: number): CatalogRow => ({
  article_id: `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`,
  product_id: `gtin_${String(index).padStart(13, '0')}`,
  gtin: String(index).padStart(13, '0'),
  name: `TEST Milch ${index}`,
  brand_name: 'TEST',
  category: 'Molkerei',
  package_size: '500 g',
  image_url: 'https://images.openfoodfacts.org/test/front.jpg',
  image_thumb_url: 'https://images.openfoodfacts.org/test/small.jpg',
  image_source_url: 'https://world.openfoodfacts.org/product/test',
  image_license: 'CC BY-SA 3.0',
  image_attribution: 'Open Food Facts contributors',
  source_url: 'https://world.openfoodfacts.org/product/test',
  labels_tags: [],
});

test('each catalog page starts after the last returned article and preserves unpriced items beyond 500', async () => {
  const count = 521;
  const rpc = supabase!.rpc as jest.Mock;
  rpc.mockImplementation((_name, options) => {
    const start = options.after_article ? Number(options.after_article.slice(-12)) + 1 : 0;
    const data = Array.from({ length: Math.min(options.page_size + 1, count - start) }, (_, index) => ({
      ...row(start + index), name: 'Artikel mit gleichem Namen',
    }));
    return { returns: jest.fn(async () => ({ data, error: null })) };
  });

  const items: Product[] = [];
  let cursor: CatalogCursor | undefined;
  do {
    const page = await loadCatalogPage(' Apfel ', 'obst-gemuese', cursor);
    items.push(...page.items);
    cursor = page.next;
  } while (cursor);

  expect(items.map((item) => item.id)).toEqual(Array.from({ length: count }, (_, index) => row(index).article_id));
  expect(items.every((item) => item.prices.length === 0)).toBe(true);
  expect(rpc).toHaveBeenNthCalledWith(1, 'catalog_page', {
    term: 'Apfel', categories: ['Obst & Gemüse', 'Obst', 'Gemüse'], after_name: null, after_article: null, page_size: 40,
  });
  expect(rpc).toHaveBeenNthCalledWith(2, 'catalog_page', {
    term: 'Apfel', categories: ['Obst & Gemüse', 'Obst', 'Gemüse'], after_name: 'Artikel mit gleichem Namen',
    after_article: row(39).article_id, page_size: 40,
  });
});

test('failed catalog reads are surfaced for the local search fallback', async () => {
  (supabase!.rpc as jest.Mock).mockReturnValue({ returns: jest.fn(async () => ({ error: { message: 'offline' }, data: null })) });
  await expect(loadCatalogPage('Milch')).rejects.toThrow('offline');
});

test('the assigned category and image provenance come from the catalog response', () => {
  const product = catalogProduct({ ...row(1), category: 'Getränke' });
  expect(product.categoryId).toBe('getraenke');
  expect(product.imageCredit).toContain('CC BY-SA 3.0');
  expect(product.imageThumbUrl).toContain('small.jpg');
  expect(product.imageSourcePage).toBe('https://world.openfoodfacts.org/product/test');
  expect(searchCatalog([product], 'TEST Milch', 'molkerei-eier')).toEqual([]);
  expect(searchCatalog([product], product.gtin!, 'getraenke')).toEqual([product]);
  expect(catalogProduct({ ...row(1), image_license: null }).imageUrl).toBe('');
  expect(catalogProduct({ ...row(1), image_url: null }).imageThumbUrl).toBeUndefined();
  expect(catalogProduct(row(1)).imageAi).toBeUndefined();
  expect(catalogProduct({ ...row(1), image_ai: true }).imageAi).toBe(true);
  expect(catalogProduct({ ...row(1), image_ai: true, image_license: null }).imageAi).toBeUndefined();
});

test('extra categories from the catalog make an article findable in a second aisle', () => {
  const product = catalogProduct({ ...row(1), category: 'Vegetarisch & vegan', extra_categories: ['Käse', 'Vegetarisch & vegan', 'Unbekannt'] });
  expect(product.categoryId).toBe('vegan');
  expect(product.extraCategoryIds).toEqual(['kaese']);
  expect(searchCatalog([product], 'TEST Milch', 'kaese')).toEqual([product]);
  expect(searchCatalog([product], 'TEST Milch', 'vegan')).toEqual([product]);
  expect(searchCatalog([product], 'TEST Milch', 'getraenke')).toEqual([]);
  expect(catalogProduct(row(1)).extraCategoryIds).toBeUndefined();
});

test('a price is joined by article id without transferring it to another pack with the same barcode', async () => {
  const item = catalogProduct(row(1));
  const priced: Product = { ...item, prices: [{ storeId: 'lidl', price: 2, source: 'Open Prices', observedAt: '2026-11-27', demo: false }] };
  const sibling = { ...row(2), gtin: row(1).gtin };
  products.push(priced);
  try {
    (supabase!.rpc as jest.Mock).mockReturnValue({ returns: jest.fn(async () => ({ data: [row(1), sibling], error: null })) });
    const { items } = await loadCatalogPage('Milch');
    expect(items[0].prices).toEqual(priced.prices);
    expect(items[1].prices).toEqual([]);
  } finally {
    products.pop();
  }
});

test('old barcode-based shopping list ids are restored by exact lookup', async () => {
  const previous = [...catalogProducts];
  const item = row(222);
  const oldId = item.product_id;
  (supabase!.rpc as jest.Mock).mockReturnValue({ returns: jest.fn(async () => ({ data: [item], error: null })) });
  try {
    await hydrateCatalogProducts([oldId, oldId]);
    expect(supabase!.rpc).toHaveBeenLastCalledWith('catalog_page', {
      term: oldId, categories: null, after_name: null, after_article: null, page_size: 40,
    });
    expect(getProduct(oldId)).toMatchObject({ id: oldId, name: item.name, prices: [] });
  } finally {
    catalogProducts.splice(0, catalogProducts.length, ...previous);
  }
});

test('searching the maximum loaded 10,000 local records takes less than 100 ms', () => {
  const products = Array.from({ length: 10_000 }, (_, i) => catalogProduct(row(i)));
  const start = performance.now();
  // „99“ am Wortanfang (99, 990–999, 9900–9999) oder am Ende der GTIN (…99), nicht in „199“.
  expect(searchCatalog(products, 'MILCH 99')).toHaveLength(208);
  expect(performance.now() - start).toBeLessThan(100);
});

test('grouping uses each market observation, keeps source/date and sorts stably', () => {
  const a = catalogProduct(row(1)), b = catalogProduct(row(2));
  a.prices = [{ storeId: 'lidl', price: 3, source: 'Open Prices', observedAt: '2026-11-27', demo: false },
    { storeId: 'rewe', price: 4, source: 'Community', observedAt: '2026-11-25', demo: false }];
  b.prices = [{ storeId: 'lidl', price: 2, source: 'Open Prices', observedAt: '2026-11-26', demo: false }];
  const groups = groupByMarket([a, b], ['lidl']);
  expect(groups).toHaveLength(1);
  expect(groups[0].observedAt).toBe('2026-11-27');
  expect(groups[0].items.map((item) => item.product.id)).toEqual([b.id, a.id]);
  expect(groups[0].items[0].observation).toBe(b.prices[0]);
  expect(a.prices[0].price).toBe(3);
});

test('the brand type comes from the catalog row; unknown or missing stays empty', () => {
  expect(catalogProduct({ ...row(1), brand_type: 'private_label' }).brandType).toBe('private_label');
  expect(catalogProduct({ ...row(1), brand_type: 'manufacturer' }).brandType).toBe('manufacturer');
  expect(catalogProduct({ ...row(1), brand_type: 'unknown' })).not.toHaveProperty('brandType');
  expect(catalogProduct(row(1))).not.toHaveProperty('brandType');
});
