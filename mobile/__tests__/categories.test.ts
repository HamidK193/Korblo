import { BASIC_CATEGORIES } from '@/data/basic-categories';
import { categories, currentCategoryId } from '@/data/products';
import { catalogCategoryId } from '@/lib/catalog';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

// data/categories.json is the single source of truth for the aisles (docs/KATEGORIEN.md).
const taxonomy: { categories: { id: string; name: string }[] } = require('../../data/categories.json');

test('the app categories match data/categories.json in ids, names and order', () => {
  expect(categories.map(({ id, label }) => ({ id, name: label })))
    .toEqual(taxonomy.categories.map(({ id, name }) => ({ id, name })));
});

test('home short labels are short and the retired names are gone', () => {
  for (const category of categories) expect(category.shortLabel.length).toBeLessThanOrEqual(12);
  const shown = categories.flatMap((category) => [category.label, category.shortLabel]);
  for (const retired of ['Frische', 'Trockenware', 'Milch & Käse', 'Brot & Back', 'Backen']) expect(shown).not.toContain(retired);
});

test('catalog names, including the retired ones, map onto the new categories', () => {
  expect(catalogCategoryId('Milch, Molkerei & Eier')).toBe('molkerei-eier');
  expect(catalogCategoryId('Käse')).toBe('kaese');
  expect(catalogCategoryId('Frühstück')).toBe('fruehstueck');
  expect(catalogCategoryId('Molkerei')).toBe('molkerei-eier');
  expect(catalogCategoryId('Trockenware')).toBe('vorrat');
  expect(catalogCategoryId('Frische')).toBe('fertiges-feinkost');
  expect(catalogCategoryId('Tierbedarf')).toBe('tier');
  expect(catalogCategoryId('Tierfutter')).toBe('tier');
  expect(catalogCategoryId('Baby & Tier')).toBe('baby');
  expect(catalogCategoryId(null)).toBe('sonstiges');
});

test('cached products with the earlier app ids move to the new categories', () => {
  expect(currentCategoryId('milch')).toBe('molkerei-eier');
  expect(currentCategoryId('frische')).toBe('fertiges-feinkost');
  expect(currentCategoryId('getraenke')).toBe('getraenke');
  expect(currentCategoryId('baby-tier')).toBe('baby');
  expect(currentCategoryId('tierbedarf')).toBe('tier');
  expect(currentCategoryId('unbekannt')).toBe('sonstiges');
});

test('every product type (Basics) has the category of its standard product', () => {
  const types: { types: { id: string }[] } = require('../../data/product_types.json');
  const standard: { id: string; category: string }[] = require('../../data/standard_products.json');
  const categoryOf = new Map(standard.map((item) => [item.id, catalogCategoryId(item.category)]));
  const expected = Object.fromEntries(types.types.map(({ id }) => [id, categoryOf.get(id)]));
  expect(BASIC_CATEGORIES).toEqual(expected);
  const known = new Set(categories.map((category) => category.id));
  for (const id of Object.values(BASIC_CATEGORIES)) expect(known.has(id)).toBe(true);
});
