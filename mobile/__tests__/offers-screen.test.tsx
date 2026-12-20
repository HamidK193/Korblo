import { fireEvent, render, screen } from '@testing-library/react-native';

import OffersScreen from '@/app/(tabs)/angebote';
import { offerListing } from '@/lib/offers';
import type { PriceDataStatus } from '@/state/app-state';

const mockState = {
  priceData: { kind: 'demo', reloading: true, background: true } as PriceDataStatus,
  activeStoreIds: ['lidl'],
  nearby: null,
  reloadPrices: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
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
