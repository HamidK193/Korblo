import { render, screen } from '@testing-library/react-native';

import { ProductImage } from '@/components/product-image';
import { getProduct } from '@/data/products';
import { startFilter } from '@/lib/home-rows';
import { neutralImageId } from '@/lib/neutral-image';

// Koordination 13.12.2026 (Fund im Rundgang: „Barilla Spaghetti N.5“ mit dem Penne-Bild des Basics „Spaghetti“):
// Ein neutrales Bild steht nur neben dem Namen des Basics, nie neben einer Marke. Der Markenartikel zeigt sein
// eigenes Bild oder die Schrift-Kachel.

const mockKi = { source: { uri: 'https://example.org/pasta.webp' }, thumb: { uri: 'https://example.org/pasta-thumb.webp' } };
jest.mock('@/lib/ki-basic-images', () => ({
  useKiBasicImage: (id: string | undefined) => (id === 'pasta_500' ? mockKi : undefined),
}));
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: { accessibilityLabel?: string }) => require('react').createElement(View, { testID: 'image', accessibilityLabel: props.accessibilityLabel }) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const barilla = getProduct('pasta_500')!;

test('the demo product with the Basics id but a brand gets no neutral image', () => {
  expect(barilla.brand).toBe('Barilla');
  expect(neutralImageId(barilla)).toBeUndefined();
  expect(neutralImageId({ ...barilla, brand: '' })).toBe('pasta_500');
  expect(neutralImageId({ ...barilla, brand: '  ' })).toBe('pasta_500');
});

test('a brand product shows the text tile, the same type without brand the neutral image', async () => {
  await render(<ProductImage product={barilla} iconSize={70} />);
  expect(screen.queryByTestId('image')).toBeNull();
  expect(screen.getByLabelText('Kein Produktbild verfügbar')).toBeOnTheScreen();

  await render(<ProductImage product={{ ...barilla, brand: '', name: 'Spaghetti' }} iconSize={70} />);
  expect(screen.getByTestId('image').props.accessibilityLabel).toBe('KI-Bild der Packung');
});

test('Start counts a neutral image only for products without brand', () => {
  const ki = new Map([['pasta_500', mockKi]]) as unknown as Parameters<typeof startFilter>[0];
  const shown = startFilter(ki, false);
  expect(shown({ ...barilla, imageUrl: '', imageThumbUrl: undefined })).toBe(false);
  expect(shown({ ...barilla, brand: '', imageUrl: '', imageThumbUrl: undefined })).toBe(true);
  expect(shown({ ...barilla, imageUrl: 'https://example.org/barilla.jpg' })).toBe(true);
});
