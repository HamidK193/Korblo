import { fireEvent, render, screen } from '@testing-library/react-native';

const list = (id: string, name: string) => ({ id, name, emoji: '🛒', lines: [{ productId: 'a', quantity: 1 }], checked: [], createdAt: '2026-12-01' });
const mockShare = jest.fn(async () => undefined);
const mockFamily = {
  households: [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'family' }],
  members: [{ userId: 'u1', householdId: 'h1', displayName: 'Test', role: 'admin' }],
  sharedLists: [],
  limits: {},
  session: { user: { id: 'u1' } },
  personalHouseholdId: undefined,
  leaveGroup: jest.fn(),
  shareListWithGroup: mockShare,
  openSharedList: jest.fn(),
};
const mockLists = [list('l1', 'Wocheneinkauf'), list('l2', 'Party'), list('l3', 'Grillen'), list('l4', 'Urlaub')];
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/state/app-state', () => ({ useAppState: () => ({ lists: mockLists }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: 'h1' }),
  Stack: { Screen: () => null },
}));

import GroupScreen from '@/app/familie/[id]';

test('„Eigenen Korb teilen“ lists every own Korb on the page, with „Abbrechen“ (no three-button dialog)', async () => {
  await render(<GroupScreen />);
  expect(screen.queryByText('Welchen Korb teilen?')).toBeNull();
  await fireEvent.press(screen.getByText('Eigenen Korb teilen'));
  expect(screen.getByText('WELCHEN KORB TEILEN?')).toBeOnTheScreen();
  for (const name of ['Wocheneinkauf', 'Party', 'Grillen', 'Urlaub']) expect(screen.getByText(`🛒 ${name}`)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Abbrechen'));
  expect(screen.queryByText('WELCHEN KORB TEILEN?')).toBeNull();
  expect(mockShare).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Eigenen Korb teilen'));
  await fireEvent.press(screen.getByText('🛒 Urlaub'));
  expect(mockShare).toHaveBeenCalledWith(mockLists[3], 'h1');
  expect(screen.queryByText('WELCHEN KORB TEILEN?')).toBeNull();
});
