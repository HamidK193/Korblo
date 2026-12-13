import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { applyColorScheme, DarkColors, LightColors } from '@/constants/theme';

// Durchgang 13.12.2026: Im dunklen Modus standen Produktbilder als weiße Kästen auf dunklem Grund. Fotos liegen dort
// auf einer hellen Fläche mit Rundung und feinem Rand; die Schrift-Kachel ohne Foto bleibt dunkel.

jest.mock('@/lib/ki-basic-images', () => ({ useKiBasicImage: () => undefined }));
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: () => require('react').createElement(View, { testID: 'image' }) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const product = { id: 'x', name: 'Butter', categoryId: 'fruehstueck', imageUrl: 'https://example.org/butter.jpg' };

function frame() {
  const root = screen.toJSON();
  if (!root || Array.isArray(root)) throw new Error('kein Rahmen');
  return StyleSheet.flatten(root.props.style);
}

afterEach(() => applyColorScheme('light'));

test('dark mode puts a photo on a light rounded mat with a fine border, over the caller colour', async () => {
  applyColorScheme('dark');
  await render(<ProductImage product={product} style={{ width: 56, height: 56, backgroundColor: DarkColors.card }} />);
  expect(screen.getByTestId('image')).toBeOnTheScreen();
  const style = frame();
  expect(style.backgroundColor).toBe(LightColors.card);
  expect(style.borderColor).toBe(DarkColors.border);
  expect(style.borderWidth).toBeGreaterThan(0);
  expect(style.borderRadius).toBeGreaterThan(0);
  expect(style.overflow).toBe('hidden');
});

test('dark mode keeps the dark tile without a photo, light mode stays as before', async () => {
  applyColorScheme('dark');
  await render(<ProductImage product={{ ...product, imageUrl: '' }} iconSize={70} />);
  expect(frame().backgroundColor).toBe(DarkColors.tile);
  expect(frame().borderWidth).toBeUndefined();

  applyColorScheme('light');
  await render(<ProductImage product={product} style={{ backgroundColor: LightColors.card }} />);
  expect(frame().backgroundColor).toBe(LightColors.card);
  expect(frame().borderWidth).toBeUndefined();
});
