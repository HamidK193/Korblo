import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import OffersScreen from '@/app/(tabs)/angebote';
import { offerListing } from '@/lib/offers';
import type { PriceDataStatus } from '@/state/app-state';
import { testProduct } from './red/fixtures';

const mockState = {
  priceData: { kind: 'demo', reloading: true, background: true } as PriceDataStatus,
  activeStoreIds: ['lidl'],
  nearby: null,
  cart: [],
  addToCart: jest.fn(),
  reloadPrices: jest.fn(),
};
const mockFamily = { authReady: true, session: null as { user: { id: string } } | null, confirmedGroupsWithoutPlus: false };
const mockPlus = { active: false, confirmedNoPlus: true };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/state/plus-state', () => ({ usePlus: () => mockPlus }));
jest.mock('@/lib/offers', () => ({ ...jest.requireActual('@/lib/offers'), offerListing: jest.fn(() => []) }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

test('offers progress, error with retry, and successful empty result are distinct', async () => {
  const view = await render(<OffersScreen />);
  expect(screen.getByText('Angebote werden geladen …')).toBeOnTheScreen();
  expect(screen.queryByText('Keine Angebotsbeobachtungen')).toBeNull();
  expect(offerListing).not.toHaveBeenCalled();

  mockState.priceData = { kind: 'offline', reloading: false };
  await view.rerender(<OffersScreen />);
  expect(screen.queryByText('Keine Angebotsbeobachtungen')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Erneut laden' }));
  expect(mockState.reloadPrices).toHaveBeenCalledTimes(1);

  mockState.priceData = { kind: 'live', reloading: false };
  await view.rerender(<OffersScreen />);
  expect(screen.getByText('Keine Angebotsbeobachtungen')).toBeOnTheScreen();
});

test('shows only an explicit Android preview and keeps the product count and add action', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const previous = process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW;
  const openMail = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const deal = { ...testProduct.prices[1], regularPrice: 2 };
  const offers = Array.from({ length: 10 }, (_, index) => ({
    product: { ...testProduct, id: `beispiel-${index + 1}`, name: `Artikel ${index + 1}`, brand: '', prices: [deal] }, deal,
  }));
  mockState.priceData = { kind: 'live', reloading: false };
  jest.mocked(offerListing).mockReturnValue(offers);
  delete process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW;
  try {
    const view = await render(<OffersScreen />);
    expect(screen.getByText('10 Angebote')).toBeOnTheScreen();
    expect(screen.queryByText('Anzeige')).toBeNull();
    expect(screen.queryByText('Testanzeige')).toBeNull();

    process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW = 'true';
    await view.rerender(<OffersScreen />);
    expect(screen.getAllByText('Testanzeige')).toHaveLength(1);
    expect(screen.getByText('10 Angebote')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Artikel 1 in den Korb legen' }));
    expect(mockState.addToCart).toHaveBeenCalledWith('beispiel-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Anzeige melden' }));
    expect(openMail).toHaveBeenCalledWith(`mailto:support@korblo.de?subject=${encodeURIComponent('Anzeige melden (angebote-vorschau)')}`);

    jest.mocked(offerListing).mockReturnValue(offers.slice(1));
    await view.rerender(<OffersScreen />);
    expect(screen.getByText('9 Angebote')).toBeOnTheScreen();
    expect(screen.queryByText('Testanzeige')).toBeNull();
    jest.mocked(offerListing).mockReturnValue(offers);

    mockFamily.authReady = false;
    await view.rerender(<OffersScreen />);
    expect(screen.queryByText('Testanzeige')).toBeNull();
    mockFamily.authReady = true;
    mockFamily.session = { user: { id: 'konto' } };
    await view.rerender(<OffersScreen />);
    expect(screen.queryByText('Testanzeige')).toBeNull();
    mockFamily.confirmedGroupsWithoutPlus = true;
    await view.rerender(<OffersScreen />);
    expect(screen.getByText('Testanzeige')).toBeOnTheScreen();
    mockPlus.active = true;
    await view.rerender(<OffersScreen />);
    expect(screen.queryByText('Testanzeige')).toBeNull();
    mockPlus.active = false;
    mockPlus.confirmedNoPlus = false;
    await view.rerender(<OffersScreen />);
    expect(screen.queryByText('Testanzeige')).toBeNull();
    mockPlus.confirmedNoPlus = true;
    mockState.priceData = { kind: 'cached', reloading: false };
    await view.rerender(<OffersScreen />);
    expect(screen.queryByText('Testanzeige')).toBeNull();
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW;
    else process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW = previous;
    jest.restoreAllMocks();
  }
});
