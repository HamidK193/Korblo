import './red/native-mocks';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { SearchResultRow } from '@/components/search-result-row';
import type { Product } from '@/data/products';
import { mockState, testProduct } from './red/fixtures';

// Synthetischer Artikel mit langer Packungsangabe und einem Lidl-Preis vom 03.12.2026.
const sixPack: Product = {
  ...testProduct, id: 'ux-six-pack', name: 'TEST Mineralwasser', packageSize: '6 × 1,5 l',
  prices: [{ storeId: 'lidl', price: 1.99, regularPrice: 2.49, source: 'Open Prices', observedAt: '2026-12-03', demo: false }],
};
const unpriced: Product = { ...testProduct, id: 'ux-no-price', prices: [] };

test('the package stands in its own line without numberOfLines; the name has at most two lines', async () => {
  await render(<ProductCard product={sixPack} />);
  const pack = screen.getByText('6 × 1,5 l');
  expect(pack.props.numberOfLines).toBeUndefined();
  expect(pack).toHaveTextContent('6 × 1,5 l', { exact: true });
  expect(screen.getByText('TEST Mineralwasser', { exact: false }).props.numberOfLines).toBe(2);
});

test('the date reads 03.12.26 without „Beobachtet am“, the chain stands bottom left, no AI label', async () => {
  await render(<ProductCard product={sixPack} />);
  expect(screen.getByText('03.12.26')).toBeOnTheScreen();
  expect(screen.queryByText(/Beobachtet am/)).toBeNull();
  expect(screen.getByText('Lidl')).toBeOnTheScreen();
  expect(screen.queryByText(/KI/)).toBeNull();
});

test('hideChain hides the chain on tile and row', async () => {
  const tile = await render(<ProductCard product={sixPack} hideChain />);
  expect(screen.queryByText('Lidl')).toBeNull();
  expect(screen.getByText('03.12.26')).toBeOnTheScreen();
  await tile.unmount();
  await render(<SearchResultRow product={sixPack} observation={sixPack.prices[0]} hideChain onPress={jest.fn()} onAdd={jest.fn()} />);
  expect(screen.queryByText('Lidl')).toBeNull();
  expect(screen.getByText('03.12.26')).toBeOnTheScreen();
});

test('without a price the tile is a quiet card with „Noch kein Preis“ and „Preis melden“ instead of null', async () => {
  await render(<ProductCard product={unpriced} />);
  expect(screen.getByText('Noch kein Preis')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('link', { name: 'Preis melden für TEST Produkt' }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/preis-melden/[id]', params: { id: 'ux-no-price' } });
});

test('an offer without a comparison price shows „Angebot“ but no made-up percentage', async () => {
  const observation = { ...sixPack.prices[0], regularPrice: undefined, isOffer: true };
  await render(<ProductCard product={{ ...sixPack, prices: [observation] }} />);
  expect(screen.getByText('Angebot')).toBeOnTheScreen();
  expect(screen.queryByText(/%/)).toBeNull();
});

test('tile and row share spoken price details; a tile has an independent cart button', async () => {
  const tile = await render(<ProductCard product={sixPack} width={153} />);
  const tileLabel = screen.getByRole('button', { name: /^TEST Mineralwasser,/ }).props.accessibilityLabel;
  expect(tileLabel).toMatch(/^TEST Mineralwasser, 6 × 1,5 l, 1,99\s€ statt 2,49\s€, −20 %, bei Lidl, Beobachtet am 03\.12\.2026$/);
  expect(screen.getByText(/^1,99\s€/).parent).toBe(screen.getByText(/^2,49\s€/).parent);
  expect(screen.getByText(/^2,49\s€/)).toHaveStyle({ textDecorationLine: 'line-through' });
  expect(screen.getByText('−20 %')).toBeOnTheScreen();
  expect(screen.getByText('In den Korb')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'TEST Mineralwasser in den Korb legen' })).toBeOnTheScreen();
  await tile.unmount();

  const onAdd = jest.fn();
  await render(<SearchResultRow product={sixPack} observation={sixPack.prices[0]} onPress={jest.fn()} onAdd={onAdd} />);
  expect(screen.getByRole('button', { name: /^TEST Mineralwasser,/ }).props.accessibilityLabel).toBe(tileLabel);
  expect(screen.getByText('−20 %')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'TEST Mineralwasser in den Korb legen' }));
  expect(onAdd).toHaveBeenCalled();
});

test('the card still opens its article, and the basket action adds another pack when marked „Im Korb“', async () => {
  (router.push as jest.Mock).mockClear();
  mockState.addToCart.mockClear();
  mockState.cart = [{ productId: sixPack.id, quantity: 1 }];
  try {
    await render(<ProductCard product={sixPack} width={153} />);
    expect(screen.getByText('Im Korb')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'TEST Mineralwasser, 1 im Korb, eine weitere Packung hinzufügen' }));
    expect(mockState.addToCart).toHaveBeenCalledWith(sixPack.id);
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /^TEST Mineralwasser, 6 × 1,5 l/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/produkt/[id]', params: { id: sixPack.id } });
  } finally {
    mockState.cart = [];
  }
});


test('a discounted search result leaves room for the name and pack metadata at 360 dp', async () => {
  const size = Dimensions.get.bind(Dimensions);
  const dimensions = jest.spyOn(Dimensions, 'get').mockImplementation((name) => ({ ...size(name), width: 360 }));
  try {
    await render(<SearchResultRow product={{ ...sixPack, searchKind: 'water_still' }}
      observation={sixPack.prices[0]} showSearchKind onPress={jest.fn()} onAdd={jest.fn()} />);
    const details = screen.getByText('6 × 1,5 l · Still').parent!;
    expect(within(details).getByText('TEST Mineralwasser')).toBeOnTheScreen();
    expect(within(details).getByText('−20 %')).toBeOnTheScreen();
    expect(screen.getByText('03.12.26')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'TEST Mineralwasser in den Korb legen' })).toBeOnTheScreen();
  } finally {
    dimensions.mockRestore();
  }
});
