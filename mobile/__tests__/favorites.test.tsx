import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import type { BasicOffer } from '@/lib/basics';

const mockState = {
  favorites: ['butter_250'],
  cart: [] as { productId: string; quantity: number }[],
  checked: [] as string[],
  lists: [{ id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines: [], checked: [], createdAt: '2026-12-01' }],
  activeList: { id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines: [], checked: [], createdAt: '2026-12-01' },
  activeStoreIds: ['lidl', 'aldi'],
  planChoice: { kind: 'auto' },
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false },
  trips: [] as { id: string }[],
  addToCart: jest.fn(),
  toggleFavorite: jest.fn(),
  replaceListContent: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ households: [], syncStatus: {}, itemMeta: {}, memberName: () => undefined, session: null, limits: {}, isReadOnly: () => false }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), navigate: jest.fn() };
  return {
    router,
    useRouter: () => router,
    Link: ({ children }: { children: React.ReactNode }) => children,
    // Tab sichtbar: wie useEffect.
    useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
  };
});
const mockOffers: BasicOffer[] = [{
  id: '11111111-2222-4333-8444-555566667777', basicType: 'butter_250', basicName: 'Butter · 250 g', productName: 'Butter',
  brandName: 'Milsani', retailerName: 'Aldi Süd', retailerKey: 'aldi süd', price: 0.99, comparablePrice: 0.99,
  referenceAmount: 250, referenceUnit: 'g', packageAmount: 250, packageUnit: 'g', packageLabel: '250 g',
  observedAt: '2026-12-08', requiresApp: false,
}];
jest.mock('@/lib/basics', () => ({ ...jest.requireActual('@/lib/basics'), loadBasicOffers: async () => mockOffers }));

import ListScreen from '@/app/(tabs)/warenkorb';

test('A26/A14: favourites via the switch show the list price; the Android back button returns to „Einkauf“', async () => {
  const handlers: (() => boolean)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    handlers.push(handler as () => boolean);
    return { remove: () => handlers.splice(handlers.indexOf(handler as () => boolean), 1) };
  });

  await render(<ListScreen />);
  expect(screen.getByRole('button', { name: 'Korb wechseln: Wocheneinkauf' })).toBeOnTheScreen();
  expect(handlers).toHaveLength(0);

  // Kein Herz-Knopf mehr im Kopf: der Umschalter „Einkauf · Favoriten“ wechselt die Ansicht.
  expect(screen.queryByLabelText('Favoriten')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Favoriten' }));
  expect(screen.getByRole('tab', { name: 'Favoriten' })).toBeSelected();
  expect(await screen.findByText('0,99 €')).toBeOnTheScreen();
  // Derselbe Kopf wie im Einkauf, ohne Zurück-Link und ohne langen Einleitungstext.
  expect(screen.getByRole('button', { name: 'Korb wechseln: Wocheneinkauf' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Mehr zum Korb' })).toBeOnTheScreen();
  expect(screen.queryByText(/Lieblingsprodukte/)).not.toBeOnTheScreen();
  expect(screen.getByLabelText('Butter aus Favoriten entfernen')).toBeOnTheScreen();
  // Kein Demo-Preis neben dem echten Basics-Preis, Knopf heißt wie überall.
  expect(screen.queryByText('1,49 €')).not.toBeOnTheScreen();
  expect(screen.getByText('In den Korb')).toBeOnTheScreen();
  expect(screen.queryByText(/nächsten Version/)).not.toBeOnTheScreen();
  expect(handlers).toHaveLength(1);

  let handled = false;
  await act(async () => {
    handled = handlers[0]();
  });
  expect(handled).toBe(true);
  expect(screen.queryByText('In den Korb')).not.toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Einkauf' })).toBeSelected();
  expect(handlers).toHaveLength(0);
});
