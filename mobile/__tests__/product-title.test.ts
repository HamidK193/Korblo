import { productTitle, tileLines } from '@/lib/product-title';

test('the brand is not repeated when the name already contains it', () => {
  expect(productTitle({ brand: 'Ehrmann', name: 'Ehrmann Almighurt' })).toBe('Ehrmann Almighurt');
  expect(productTitle({ brand: 'müller', name: 'Müller Joghurt' })).toBe('Müller Joghurt');
  expect(productTitle({ brand: 'MILKA', name: 'Alpenmilch Schokolade von Milka' })).toBe('Alpenmilch Schokolade von Milka');
  expect(productTitle({ brand: 'Gut & Günstig', name: 'Eier gut & günstig' })).toBe('Eier gut & günstig');
});

test('the brand is prepended when the name does not contain it as a word', () => {
  expect(productTitle({ brand: 'Weihenstephan', name: 'H-Milch 1,5 %' })).toBe('Weihenstephan H-Milch 1,5 %');
  expect(productTitle({ brand: 'Ja', name: 'Jasmin Reis' })).toBe('Ja Jasmin Reis');
  expect(productTitle({ brand: ' Kölln ', name: 'Zarte Haferflocken ' })).toBe('Kölln Zarte Haferflocken');
});

test('an empty brand or name leaves the other part alone', () => {
  expect(productTitle({ brand: '', name: 'Bananen' })).toBe('Bananen');
  expect(productTitle({ brand: 'Chiquita', name: '' })).toBe('Chiquita');
});

test('the text tile shows brand, name without the brand and the pack', () => {
  expect(tileLines({ brand: 'Müller', name: 'Müller Joghurt mit der Ecke Schoko Flakes', packageSize: '150 g' }))
    .toEqual({ brand: 'Müller', name: 'Joghurt mit der Ecke Schoko Flakes', packageSize: '150 g' });
  expect(tileLines({ brand: 'Müllermilch', name: 'Müller Joghurt', packageSize: '' }))
    .toEqual({ brand: 'Müllermilch', name: 'Müller Joghurt', packageSize: undefined });
  expect(tileLines({ brand: "Beck's", name: "Beck's", packageSize: '20 × 0,5 l' }).name).toBe("Beck's");
  expect(tileLines({ brand: 'Landliebe', name: 'Butter Landliebe', packageSize: '250 g' }).name).toBe('Butter');
  expect(tileLines({ brand: 'Gut & Günstig', name: 'Eier gut & günstig, 10 Stück', packageSize: '' }).name).toBe('Eier, 10 Stück');
});
