import {
  catalogProduct, hydrateCatalogProducts, loadCatalogPage, rankSearchHits, retryOnTimeout, searchCatalog, type CatalogCursor, type CatalogRow,
} from '@/lib/catalog';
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

// Suche und Kategorie fragen seit 14.12.2026 nur Artikel mit Preis ab; die übrigen Aufrufe bleiben unverändert.
test('onlyPriced sends only_priced, other calls keep the whole catalog', async () => {
  const rpc = supabase!.rpc as jest.Mock;
  rpc.mockReturnValue({ returns: jest.fn(async () => ({ data: [], error: null })) });
  await loadCatalogPage('Milch', undefined, { name: 'Milch A', articleId: row(3).article_id }, undefined, { onlyPriced: true });
  expect(rpc).toHaveBeenLastCalledWith('catalog_page', {
    term: 'Milch', categories: null, after_name: 'Milch A', after_article: row(3).article_id, page_size: 40, only_priced: true,
  });
  await loadCatalogPage('Milch');
  expect(rpc).toHaveBeenLastCalledWith('catalog_page', {
    term: 'Milch', categories: null, after_name: null, after_article: null, page_size: 40,
  });
});

// Der erste Aufruf nach einer Pause kann in die Zeitgrenze der Datenbank laufen (57014): zweimal neu versuchen.
test('a database timeout is retried twice, other errors are not', async () => {
  const timeout = { data: null, error: { code: '57014' } };
  const ok = { data: [1], error: null };
  const signal = new AbortController().signal;
  const once = jest.fn().mockResolvedValueOnce(timeout).mockResolvedValueOnce(ok);
  await expect(retryOnTimeout(once, signal, { waitMs: 0 })).resolves.toBe(ok);
  expect(once).toHaveBeenCalledTimes(2);

  const other = jest.fn().mockResolvedValue({ data: null, error: { code: '42501' } });
  await retryOnTimeout(other, signal, { waitMs: 0 });
  expect(other).toHaveBeenCalledTimes(1);

  const always = jest.fn().mockResolvedValue(timeout);
  await expect(retryOnTimeout(always, signal, { waitMs: 0 })).resolves.toBe(timeout);
  expect(always).toHaveBeenCalledTimes(3);
});

test('loadCatalogPage answers after one timeout with the second response', async () => {
  const rpc = supabase!.rpc as jest.Mock;
  rpc.mockReset();
  rpc.mockReturnValueOnce({ returns: jest.fn(async () => ({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } })) })
    .mockReturnValueOnce({ returns: jest.fn(async () => ({ data: [row(5)], error: null })) });
  const page = await loadCatalogPage('Milch', undefined, undefined, undefined, { onlyPriced: true });
  expect(page.items.map((item) => item.id)).toEqual([row(5).article_id]);
  expect(rpc).toHaveBeenCalledTimes(2);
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

test('maps optional search_kind without requiring the field in older responses', () => {
  expect(catalogProduct({ ...row(1), search_kind: 'cat_supplement' }).searchKind).toBe('cat_supplement');
  expect(catalogProduct({ ...row(1), search_kind: null }).searchKind).toBeUndefined();
  expect(catalogProduct(row(1)).searchKind).toBeUndefined();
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

test('the brand type comes from the catalog row; unknown or missing stays empty', () => {
  expect(catalogProduct({ ...row(1), brand_type: 'private_label' }).brandType).toBe('private_label');
  expect(catalogProduct({ ...row(1), brand_type: 'manufacturer' }).brandType).toBe('manufacturer');
  expect(catalogProduct({ ...row(1), brand_type: 'unknown' })).not.toHaveProperty('brandType');
  expect(catalogProduct(row(1))).not.toHaveProperty('brandType');
});

test('rankSearchHits: „milch“ zeigt Milch vor Milchschokolade, sonst bleibt die Reihenfolge', () => {
  const item = (id: string, name: string): Product => ({ ...products[0], id, name, brand: '', keywords: undefined, gtin: undefined });
  const hits = [item('a', 'Alpen Milchschokolade'), item('b', 'Frische Vollmilch'), item('c', 'Milchreis'), item('d', 'H-Milch 3,5 %')];
  expect(rankSearchHits(hits, 'milch').map((product) => product.id)).toEqual(['b', 'd', 'a', 'c']);
  expect(rankSearchHits(hits, '').map((product) => product.id)).toEqual(['a', 'b', 'c', 'd']);
});

// Drogerie und Tierfutter kommen seit 16.12.2026 aus Open Beauty Facts und Open Pet Food Facts (CC BY-SA 3.0).
// Den Nachweis zeigt die App nur gesammelt unter „Datenquellen“; die Daten tragen ihn trotzdem mit.
test('photos from the sister databases keep their own credit', () => {
  const beauty = catalogProduct({
    ...row(2),
    image_url: 'https://images.openbeautyfacts.org/images/products/408/450/097/9208/front_de.4.400.jpg',
    image_thumb_url: 'https://images.openbeautyfacts.org/images/products/408/450/097/9208/front_de.4.200.jpg',
    image_source_url: 'https://world.openbeautyfacts.org/product/4084500979208',
    image_attribution: 'Open Beauty Facts contributors',
    source_url: 'https://world.openbeautyfacts.org/product/4084500979208',
  });
  expect(beauty.imageUrl).toContain('images.openbeautyfacts.org');
  expect(beauty.imageCredit).toBe('Open Beauty Facts contributors · CC BY-SA 3.0');

  const pet = catalogProduct({
    ...row(3),
    image_url: 'https://images.openpetfoodfacts.org/images/products/1/front_de.3.400.jpg',
    image_source_url: 'https://world.openpetfoodfacts.org/product/1',
    image_attribution: 'Open Pet Food Facts contributors',
    source_url: 'https://world.openpetfoodfacts.org/product/1',
  });
  expect(pet.imageCredit).toBe('Open Pet Food Facts contributors · CC BY-SA 3.0');
});
