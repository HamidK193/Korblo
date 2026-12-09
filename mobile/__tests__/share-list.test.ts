import type { Product } from '@/data/products';
import { parseCartParam, parseSharedItems, shareLink, sharedListPath, shareText } from '@/lib/share-list';

const product = (id: string, name: string, brand = '', packageSize = '500 g') =>
  ({ id, name, brand, packageSize, unitAmount: 0.5, unit: 'kg', categoryId: 'vorrat', imageUrl: '', prices: [], history: [] }) as Product;

const list = {
  name: 'Wocheneinkauf',
  emoji: '🛒',
  lines: [
    { productId: 'pasta_500', quantity: 2 },
    { productId: '0b4f6c1e-1111-4222-8333-444455556666', quantity: 1 },
    { productId: 'off_4012345678901', quantity: 3 },
  ],
};

test('share link uses the web format and is read back like the web does (URLSearchParams)', () => {
  const link = shareLink(list);
  expect(link).toBe('https://korblo.de/app/?cart=pasta_500:2,0b4f6c1e-1111-4222-8333-444455556666:1,off_4012345678901:3');
  expect(parseCartParam(new URL(link).searchParams.get('cart') ?? undefined)).toEqual(list.lines);
  // IDs mit Sonderzeichen überstehen die doppelte Kodierung wie im Web.
  const odd = shareLink({ lines: [{ productId: 'a b:c,d', quantity: 120 }] });
  expect(parseCartParam(new URL(odd).searchParams.get('cart') ?? undefined)).toEqual([{ productId: 'a b:c,d', quantity: 99 }]);
});

test('cart parameter: links made by the web (%3A/%2C) work, invalid entries are dropped, at most 50 items', () => {
  const fromWeb = new URL('https://korblo.de/app/?cart=pasta_500%3A2%2Cmilk_15%3A1').searchParams.get('cart')!;
  expect(parseCartParam(fromWeb)).toEqual([{ productId: 'pasta_500', quantity: 2 }, { productId: 'milk_15', quantity: 1 }]);
  expect(parseCartParam('a:0,b:100,c:x,:2,__proto__:1,d:1.5,e:4')).toEqual([{ productId: 'e', quantity: 4 }]);
  const many = Array.from({ length: 60 }, (_, index) => `p${index}:1`).join(',');
  expect(parseCartParam(many)).toHaveLength(50);
  expect(parseCartParam(undefined)).toEqual([]);
});

test('old app links (korblo://liste?a=id*qty) stay readable', () => {
  expect(parseSharedItems('pasta_500*2,milk_15')).toEqual([{ productId: 'pasta_500', quantity: 2 }, { productId: 'milk_15', quantity: 1 }]);
});

test('incoming korblo.de share links lead to the import preview, other links stay unchanged', () => {
  expect(sharedListPath('https://korblo.de/app/?cart=pasta_500%3A2%2Cmilk_15%3A1&app=1'))
    .toBe('/liste?cart=pasta_500%3A2%2Cmilk_15%3A1');
  expect(sharedListPath('https://www.korblo.de/app?cart=a:1')).toBe('/liste?cart=a:1');
  expect(sharedListPath('https://korblo.de/app/?einladung=ABC123')).toBeNull();
  expect(sharedListPath('korblo://liste?a=pasta_500*2')).toBeNull();
  expect(sharedListPath('https://example.com/app/?cart=a:1')).toBeNull();
});

test('share text uses the titles of the list and never raw ids', () => {
  const known = new Map([
    ['pasta_500', product('pasta_500', 'Nudeln Hartweizen')],
    ['0b4f6c1e-1111-4222-8333-444455556666', product('0b4f6c1e-1111-4222-8333-444455556666', 'Maccheroni N°44', 'Barilla', 'Packung unbekannt')],
  ]);
  expect(shareText(list, (id) => known.get(id))).toBe([
    '🛒 Wocheneinkauf',
    '• 2 × Nudeln Hartweizen (500 g)',
    '• 1 × Barilla Maccheroni N°44',
    '• 3 × Artikel',
  ].join('\n'));
});
