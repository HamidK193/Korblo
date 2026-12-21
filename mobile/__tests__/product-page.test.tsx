import './red/native-mocks';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Product } from '@/data/products';
import { mockState, testProduct } from './red/fixtures';

let mockProduct: Product | undefined = testProduct;
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/data/products', () => ({
  ...jest.requireActual('@/data/products'),
  getProduct: () => mockProduct,
  productsFor: () => [mockProduct],
}));
jest.mock('@/lib/recent-products', () => ({ rememberViewedProduct: jest.fn() }));
const mockHydrate = jest.fn(async (_ids: readonly string[]) => ({ failed: false }));
jest.mock('@/lib/catalog', () => ({
  ...jest.requireActual('@/lib/catalog'),
  hydrateCatalogProducts: (ids: readonly string[]) => mockHydrate(ids),
}));
// Anzeigen an, damit sich prüfen lässt, wo der Platz steht (in der App derzeit aus).
jest.mock('@/constants/app', () => ({ ...jest.requireActual('@/constants/app'), ADS_ENABLED: true }));

import ProductScreen from '@/app/produkt/[id]';
import { rememberViewedProduct } from '@/lib/recent-products';
import { MAX_QUANTITY } from '@/lib/cloud-lists';
import { LANGUAGE_STORAGE_KEY, LanguageProvider } from '@/i18n/language';

// Alle Texte in der Reihenfolge auf dem Bildschirm.
type Node = { children: (Node | string)[] };
function texts(node: Node = screen.container as unknown as Node): string[] {
  return node.children.flatMap((child) => (typeof child === 'string' ? [child] : texts(child)));
}

beforeEach(() => {
  mockProduct = testProduct;
  jest.clearAllMocks();
});

test('unknown product: explains why and still has a „Zurück“ button (the page has no header)', async () => {
  mockProduct = undefined;
  await render(<ProductScreen />);
  expect(await screen.findByText('Produkt nicht gefunden.')).toBeOnTheScreen();
  expect(screen.getByText('Vielleicht ist es nicht mehr im Katalog.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Zurück' }));
  expect(router.back).toHaveBeenCalled();
});

test('without a connection the page says so and offers „Erneut laden“ instead of „nicht gefunden“', async () => {
  mockProduct = undefined;
  mockHydrate.mockResolvedValueOnce({ failed: true });
  await render(<ProductScreen />);
  expect(await screen.findByText('Keine Verbindung')).toBeOnTheScreen();
  expect(screen.queryByText('Produkt nicht gefunden.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Erneut laden' }));
  expect(await screen.findByText('Produkt nicht gefunden.')).toBeOnTheScreen();
  expect(mockHydrate).toHaveBeenCalledTimes(2);
});

test('opening the product remembers it for „Zuletzt angesehen“', async () => {
  await render(<ProductScreen />);
  expect(rememberViewedProduct).toHaveBeenCalledWith(expect.objectContaining({ id: 'ux-test-product' }));
});

test('English product detail preserves the product name, euro price and observation date', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  await render(<LanguageProvider enabled><ProductScreen /></LanguageProvider>);
  expect(await screen.findByText('Lowest price')).toBeOnTheScreen();
  expect(screen.getByText('TEST Produkt')).toBeOnTheScreen();
  expect(screen.getByText('Save up to 2,00 €')).toBeOnTheScreen();
  expect(screen.getAllByText(/\d{2}\.\d{2}\.\d{2}/).length).toBeGreaterThan(0);
  expect(screen.getAllByLabelText(/^Observed on \d{2}\.\d{2}\.\d{4}/).length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByRole('button', { name: 'Add to basket' }));
  expect(mockState.addToCart).toHaveBeenCalledWith('ux-test-product');
});

test('sections follow the concept; with a price „Preis melden“ sits in „Stimmt etwas nicht?“ and the footer has only „In den Korb“', async () => {
  await render(<ProductScreen />);
  const order = texts();
  const at = (text: string) => order.indexOf(text);
  const sequence = [
    'TEST Produkt', 'Günstigster Preis', 'Preise je Markt', 'Anzeige', 'Preisverlauf', 'Preisalarm setzen',
    'Produktinfos', 'Stimmt etwas nicht?', 'Preis melden', 'Fehler melden oder Vorschlag senden', 'In den Korb',
  ];
  for (const text of sequence) expect(at(text)).toBeGreaterThan(-1);
  expect(sequence.map(at)).toEqual([...sequence.map(at)].sort((a, b) => a - b));
  expect(order.filter((text) => text === 'Preis melden')).toHaveLength(1);
  expect(screen.getByText('Du sparst bis zu 2,00 €')).toBeOnTheScreen();
  expect(screen.queryByText('Woher kommt der Preis?')).not.toBeOnTheScreen();
  expect(screen.queryByText(/Open Food Facts|Datenquellen/)).not.toBeOnTheScreen();
});

test('without a price „Preis melden“ moves to the footer next to „In den Korb“', async () => {
  mockProduct = { ...testProduct, prices: [], history: [] };
  await render(<ProductScreen />);
  const order = texts();
  expect(order.filter((text) => text === 'Preis melden')).toHaveLength(1);
  expect(order.indexOf('Preis melden')).toBeGreaterThan(order.indexOf('Fehler melden oder Vorschlag senden'));
  expect(order.indexOf('Preis melden')).toBeLessThan(order.indexOf('In den Korb'));
  expect(screen.queryByText('Preise je Markt')).not.toBeOnTheScreen();
});

test('„In den Korb“ adds one pack and the page stays open', async () => {
  await render(<ProductScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'In den Korb legen' }));
  expect(mockState.addToCart).toHaveBeenCalledWith('ux-test-product');
  expect(router.back).not.toHaveBeenCalled();
});

test('in the Korb the footer shows „− 2 im Korb +“; „+“ and „−“ change the quantity', async () => {
  mockState.cart = [{ productId: 'ux-test-product', quantity: 2 }];
  try {
    await render(<ProductScreen />);
    const stepper = screen.getByTestId('product-quantity');
    expect(within(stepper).getByText('2 im Korb')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'In den Korb legen' })).toBeNull();
    for (const button of [...within(stepper).getAllByRole('button')]) {
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({ width: 52, height: 52 });
    }
    await fireEvent.press(within(stepper).getByRole('button', { name: 'Menge erhöhen' }));
    expect(mockState.setQuantity).toHaveBeenLastCalledWith('ux-test-product', 3);
    await fireEvent.press(within(stepper).getByRole('button', { name: 'Menge verringern' }));
    expect(mockState.setQuantity).toHaveBeenLastCalledWith('ux-test-product', 1);
    expect(mockState.addToCart).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  } finally {
    mockState.cart = [];
  }
});

test('„−“ at quantity 1 takes the article out of the Korb; „+“ stops at the maximum', async () => {
  mockState.cart = [{ productId: 'ux-test-product', quantity: 1 }];
  try {
    const page = await render(<ProductScreen />);
    expect(screen.getByText('1 im Korb')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'TEST Produkt aus dem Korb nehmen' }));
    expect(mockState.setQuantity).toHaveBeenLastCalledWith('ux-test-product', 0);
    await page.unmount();

    mockState.cart = [{ productId: 'ux-test-product', quantity: MAX_QUANTITY }];
    await render(<ProductScreen />);
    const plus = screen.getByRole('button', { name: 'Menge erhöhen' });
    expect(plus).toBeDisabled();
  } finally {
    mockState.cart = [];
  }
});

test('no ad inside „Preise je Markt“: the Anzeige stays a separate block below the price list', async () => {
  await render(<ProductScreen />);
  const ranking = screen.getByLabelText('Preisvergleich');
  expect(within(ranking).queryByText('Anzeige')).not.toBeOnTheScreen();
  const order = texts();
  expect(order.indexOf('Anzeige')).toBeGreaterThan(order.indexOf('Preise sind Beobachtungen und können je Filiale abweichen.'));
});

test('makes the best discount visible and keeps the observation date', async () => {
  mockProduct = {
    ...testProduct,
    prices: [{ ...testProduct.prices[1], regularPrice: 2 }],
  };
  await render(<ProductScreen />);
  expect(screen.getByText('−50 %')).toBeOnTheScreen();
  expect(screen.getAllByText('26.11.26').length).toBeGreaterThan(0);
});

test.each([1, 1.4])('opens and closes the price history and keeps its text roles at font scale %s', async (fontScale) => {
  mockProduct = { ...testProduct, history: [] };
  const getDimensions = Dimensions.get.bind(Dimensions);
  const dimensions = jest.spyOn(Dimensions, 'get').mockImplementation((name) => ({ ...getDimensions(name), width: 360, fontScale }));
  try {
    await render(<ProductScreen />);
    const disclosure = screen.getByRole('button', { name: 'Preisverlauf, Tagesbestpreise der letzten 8 Wochen' });
    expect(disclosure.props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByTestId('product-price-history-content')).not.toBeOnTheScreen();
    await fireEvent.press(disclosure);
    expect(disclosure.props.accessibilityState.expanded).toBe(true);
    const status = await screen.findByText('Noch zu wenige Preise für einen Verlauf.');
    expect(status.props.maxFontSizeMultiplier).toBe(0);
    expect(status).toHaveStyle({ fontSize: 15, lineHeight: 21 });
    expect(screen.getByText('Preisverlauf')).toHaveStyle({ fontSize: 21, lineHeight: 27 });
    expect(screen.getAllByText('Tagesbestpreise der letzten 8 Wochen')).toHaveLength(1);
    await fireEvent.press(disclosure);
    expect(disclosure.props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByTestId('product-price-history-content')).not.toBeOnTheScreen();
  } finally {
    dimensions.mockRestore();
  }
});

test('the price alert opens its sheet for the current item', async () => {
  await render(<ProductScreen />);
  await fireEvent.press(screen.getByTestId('product-price-alert'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/preisalarm/[id]', params: { id: testProduct.id } });
});
