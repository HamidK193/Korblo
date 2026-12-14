import { catalogProduct } from '@/lib/catalog';
import { familySizes, mergeFamilyDuplicates, productFamilyInfo, sizeKey, sizeLabel, sortSizes, type FamilyArticle } from '@/lib/families';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const ml = (total: string) => ({ total, unit: 'ml', count: 1, amount: total });

describe('sizeKey', () => {
  it('uses total and unit from the package', () => {
    expect(sizeKey(ml('1.5E+3'), '1.5l')).toBe('1500 ml');
    expect(sizeKey({ total: 1500, unit: 'ML' }, null)).toBe('1500 ml');
    expect(sizeKey(ml('1.5E+3'), '1,5 l')).toBe(sizeKey(ml('1500'), '1.5l'));
  });

  it('falls back to the normalised package text', () => {
    expect(sizeKey(null, '1,5 L')).toBe('1.5l');
    expect(sizeKey({ total: null, unit: 'ml' }, ' 1.5 l ')).toBe('1.5l');
    expect(sizeKey(null, '')).toBeNull();
  });
});

describe('sizeLabel', () => {
  it('formats liters, grams and multipacks', () => {
    expect(sizeLabel(ml('1.5E+3'))).toBe('1,5 l');
    expect(sizeLabel(ml('3.3E+2'))).toBe('330 ml');
    expect(sizeLabel({ total: '1E+3', unit: 'g' })).toBe('1 kg');
    expect(sizeLabel({ total: '8E+2', unit: 'g', count: 8, amount: '1E+2' })).toBe('8 × 100 g');
    expect(sizeLabel(null, '6 Stück')).toBe('6 Stück');
    // Der Packungstext aus den Daten gilt unverändert (seit 13.12.2026 einheitlich geschrieben).
    expect(sizeLabel({ total: '7.931E+3', unit: 'ml' }, '24 × 0,33 l')).toBe('24 × 0,33 l');
    expect(sizeLabel(null)).toBe('Größe unbekannt');
  });
});

type Row = { id: string; family?: string | null; size: string | null; priced?: boolean; image?: boolean };
const info = (row: Row) => ({ familyKey: row.family, sizeKey: row.size, hasPrice: Boolean(row.priced), hasImage: Boolean(row.image) });

describe('mergeFamilyDuplicates', () => {
  it('keeps one row per family and size at the first position', () => {
    const rows: Row[] = [
      { id: 'a', family: 'saskia:still wasser', size: '1500 ml' },
      { id: 'b', family: 'other', size: '1500 ml' },
      { id: 'c', family: 'saskia:still wasser', size: '1500 ml', image: true },
      { id: 'd', family: 'saskia:still wasser', size: '1500 ml', priced: true },
      { id: 'e', family: 'saskia:still wasser', size: '9000 ml' }
    ];
    expect(mergeFamilyDuplicates(rows, info).map(row => row.id)).toEqual(['d', 'b', 'e']);
  });

  it('prefers an image over the first when nobody has a price', () => {
    const rows: Row[] = [
      { id: 'a', family: 'x', size: '1 l' },
      { id: 'b', family: 'x', size: '1 l', image: true },
      { id: 'c', family: 'x', size: '1 l', image: true }
    ];
    expect(mergeFamilyDuplicates(rows, info).map(row => row.id)).toEqual(['b']);
  });

  it('never merges rows without family or size', () => {
    const rows: Row[] = [
      { id: 'a', family: null, size: '1 l' },
      { id: 'b', family: null, size: '1 l' },
      { id: 'c', family: 'x', size: null },
      { id: 'd', family: 'x', size: null }
    ];
    expect(mergeFamilyDuplicates(rows, info).map(row => row.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('familySizes', () => {
  const articles: FamilyArticle[] = [
    { article_id: 'own', package: ml('3.3E+2') },
    { article_id: 'dup', package: ml('330') },
    { article_id: 'l1', package: ml('1E+3') },
    { article_id: 'l1b', package: ml('1E+3') },
    { article_id: 'l2', package: ml('2E+3') },
    { article_id: 'can', package: ml('5E+2') },
    { article_id: 'big', package: ml('7.5E+3') }
  ];
  const prices = [
    { article_id: 'l1', price: 1.49, unit_price: 1.49, unit: 'l', observed_at: '2026-12-03' },
    { article_id: 'l1b', price: 1.29, unit_price: 1.29, unit: 'l', observed_at: '2026-12-04' },
    { article_id: 'l2', price: 1.99, unit_price: 0.995, unit: 'l', observed_at: '2026-12-05' },
    { article_id: 'dup', price: 0.5, unit_price: 1.52, unit: 'l', observed_at: '2026-12-05' }
  ];

  it('lists other sizes with a price by unit price, without the current size', () => {
    const sizes = familySizes('own', articles, prices);
    expect(sizes.map(size => [size.articleId, size.size])).toEqual([['l2', '2 l'], ['l1b', '1 l']]);
    expect(sizes[1]).toMatchObject({ price: 1.29, unitPrice: 1.29, unit: 'l', observedAt: '2026-12-04' });
  });

  // Betreiberentscheidung 14.12.2026: Größen ohne Preis (hier 500 ml und 7,5 l) stehen nicht in „Andere Größen“.
  it('leaves out sizes without a price', () => {
    const ids = familySizes('own', articles, prices).map(size => size.articleId);
    expect(ids).not.toContain('can');
    expect(ids).not.toContain('big');
    expect(familySizes('own', articles, [])).toEqual([]);
  });

  it('is empty for a family with only the current size', () => {
    expect(familySizes('own', articles.slice(0, 2), prices)).toEqual([]);
  });
});

describe('sortSizes', () => {
  it('puts sizes without unit price after those with one, by price', () => {
    const sorted = sortSizes([
      { articleId: 'a', size: 'a', price: 3, observedAt: '2026-12-01' },
      { articleId: 'b', size: 'b', price: 1, observedAt: '2026-12-01' },
      { articleId: 'c', size: 'c', price: 2, unitPrice: 2, observedAt: '2026-12-01' }
    ]);
    expect(sorted.map(size => size.articleId)).toEqual(['c', 'b', 'a']);
  });
});

describe('catalog products', () => {
  it('carry family and size from the catalog row and merge as duplicates', () => {
    const row = (id: string, size: string, image: string | null) => catalogProduct({
      article_id: id, product_id: `gtin_${id}`, gtin: null, name: 'Mineralwasser still Saskia', brand_name: 'Saskia',
      category: 'Getränke', package_size: size, image_url: image, image_thumb_url: null, image_source_url: image,
      image_license: image ? 'CC BY-SA' : null, image_attribution: image ? 'OFF' : null, source_url: null, labels_tags: null,
      has_price: false, family_key: 'saskia:still wasser', package: { total: '1.5E+3', unit: 'ml', count: 1, amount: '1.5E+3' },
    });
    const items = [row('a', '1.5l', null), row('b', '1,5 l', 'https://example.org/b.jpg')];
    expect(items[0]).toMatchObject({ familyKey: 'saskia:still wasser', sizeKey: '1500 ml' });
    expect(mergeFamilyDuplicates(items, productFamilyInfo).map((item) => item.id)).toEqual(['b']);
  });
});
