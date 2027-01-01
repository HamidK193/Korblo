import { createElement, Fragment } from 'react';

import { listCells, type ListEntry, type ListGroup } from '@/components/product-list';
import type { Product } from '@/data/products';

jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));

const entry = (id: string): ListEntry => ({
  product: { id, name: id, brand: '', categoryId: 'vorrat', packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '', history: [], prices: [] } as Product,
});
const many = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => entry(`${prefix}${index}`));
const shape = (cells: ReturnType<typeof listCells>) => cells.map((cell) =>
  cell.type === 'row' ? cell.entry.product.id : cell.type === 'more' ? `more:${cell.group}:${cell.hidden}` : cell.type);
const groups = (open: ListGroup[] = [], more = false) => ({ limit: 6, open: new Set(open), more, onMore: jest.fn() });

// UX v3 (docs/UX_V3_EINFACH.md „Suche“): je Gruppe zuerst sechs Treffer, darunter „Mehr zeigen“.
test('two groups with six each, the heading between them and „Mehr zeigen“ with the hidden count', () => {
  expect(shape(listCells(many('a', 8), many('b', 7), 'list', groups()))).toEqual([
    'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'more:items:2', 'heading', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'more:unpriced:1',
  ]);
});

test('an open group shows all; „Mehr zeigen“ without a count when only the server has more', () => {
  expect(shape(listCells(many('a', 3), [], 'list', groups([], true)))).toEqual(['a0', 'a1', 'a2', 'more:items:0']);
  expect(shape(listCells(many('a', 8), [], 'list', groups(['items'], true)))).toEqual(many('a', 8).map((item) => item.product.id));
  expect(shape(listCells([], many('b', 2), 'list', groups()))).toEqual(['b0', 'b1']);
});


test('a suggestion row follows the first six results only once, also when the first group expands', () => {
  const withSuggestions = (open: ListGroup[] = []) => ({ ...groups(open), afterPreview: createElement(Fragment) });
  expect(shape(listCells(many('a', 8), many('b', 2), 'list', withSuggestions()))).toEqual([
    'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'after-preview', 'more:items:2', 'heading', 'b0', 'b1',
  ]);
  expect(shape(listCells(many('a', 8), [], 'list', withSuggestions(['items'])))).toEqual([
    'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'after-preview', 'a6', 'a7',
  ]);
  expect(shape(listCells([], many('b', 2), 'list', withSuggestions()))).toEqual(['b0', 'b1', 'after-preview']);
});

test.each(['list', 'grid'] as const)('inserts one full-width ad between products 8 and 9 in %s', (layout) => {
  const ad = createElement(Fragment);
  const rendered = (items: ListEntry[]) => listCells(items, [], layout, undefined, ad).flatMap((cell) => {
    if (cell.type === 'offer-ad') return ['ad'];
    if (cell.type === 'row') return [cell.entry.product.id];
    if (cell.type === 'tiles') return cell.entries.map(({ product }) => product.id);
    return [];
  });
  const items = many('p', 11);
  expect(rendered(items)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'ad', 'p8', 'p9', 'p10']);
  expect(rendered(items.slice(1))).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'ad', 'p9', 'p10']);
  expect(rendered(items.slice(2))).toEqual(items.slice(2).map(({ product }) => product.id));
  expect(listCells(items, [], layout).some(({ type }) => type === 'offer-ad')).toBe(false);
});
