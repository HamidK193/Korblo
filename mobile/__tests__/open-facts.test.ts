import { openFactsName } from '@/lib/open-facts';

test('names the Open Facts database from the product page', () => {
  expect(openFactsName('https://world.openbeautyfacts.org/product/4084500979208')).toBe('Open Beauty Facts');
  expect(openFactsName('https://de.openpetfoodfacts.org/produkt/1')).toBe('Open Pet Food Facts');
  expect(openFactsName('https://world.openproductsfacts.org/product/1')).toBe('Open Products Facts');
  expect(openFactsName('https://world.openfoodfacts.org/product/1')).toBe('Open Food Facts');
  expect(openFactsName('https://evil-openbeautyfacts.org/product/1')).toBe('Open Food Facts');
  expect(openFactsName(null)).toBe('Open Food Facts');
});
