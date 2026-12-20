import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const list = (id: string, name: string) => ({ id, name, emoji: '🛒', lines: [{ productId: 'a', quantity: 1 }], checked: [], createdAt: '2026-12-01' });
import type { HouseholdLimit, SharedList } from '@/lib/family';

const mockShare = jest.fn(async () => undefined);
const mockFamily = {
  households: [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'family' }],
  members: [{ userId: 'u1', householdId: 'h1', displayName: 'Test', role: 'admin' }],
  sharedLists: [] as SharedList[],
  limits: {} as Record<string, HouseholdLimit>,
  createGroupBasket: jest.fn(async () => undefined),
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
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({ id: 'h1' }),
    Stack: { Screen: () => null },
  };
});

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

test('creates a named basket in the current group, with no copy or active-basket change', async () => {
  mockFamily.createGroupBasket.mockClear();
  await render(<GroupScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Neuer gemeinsamer Korb' }));
  expect(screen.getByRole('button', { name: 'Korb anlegen' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Name des Korbs'), '  Grillabend  ');
  await fireEvent.press(screen.getByRole('button', { name: 'Korb anlegen' }));
  await waitFor(() => expect(screen.queryByLabelText('Name des Korbs')).toBeNull());
  expect(mockFamily.createGroupBasket).toHaveBeenCalledTimes(1);
  expect(mockFamily.createGroupBasket).toHaveBeenCalledWith('h1', 'Grillabend');
  expect(mockFamily.openSharedList).not.toHaveBeenCalled();
});

test('shows the server basket limit and opens the Plus screen when the free slot is occupied', async () => {
  const { router } = jest.requireMock('expo-router');
  mockFamily.createGroupBasket.mockClear();
  mockFamily.limits = { h1: { householdId: 'h1', plus: false, members: 1, memberLimit: 2, lists: 1, listLimit: 1, liveListId: 's1' } };
  try {
    await render(<GroupScreen />);
    expect(screen.getByText('1 von 1 Korb · weitere Körbe mit Korblo Plus')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Neuer gemeinsamer Korb/ }));
    expect(router.push).toHaveBeenCalledWith('/plus');
    expect(mockFamily.createGroupBasket).not.toHaveBeenCalled();
  } finally {
    mockFamily.limits = {};
  }
});

test('Plus shows and opens two baskets in the same group independently', async () => {
  const { router } = jest.requireMock('expo-router');
  const first = { id: 's1', householdId: 'h1', name: 'Wocheneinkauf', emoji: '🛒' };
  const second = { id: 's2', householdId: 'h1', name: 'Grillabend', emoji: '🛒' };
  mockFamily.sharedLists = [first, second];
  mockFamily.limits = { h1: { householdId: 'h1', plus: true, members: 1, memberLimit: 6, lists: 2, listLimit: null, liveListId: null } };
  try {
    await render(<GroupScreen />);
    expect(screen.getByText('2 gemeinsame Körbe · unbegrenzt mit Korblo Plus')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('🛒 Wocheneinkauf'));
    expect(mockFamily.openSharedList).toHaveBeenLastCalledWith(first);
    await fireEvent.press(screen.getByText('🛒 Grillabend'));
    expect(mockFamily.openSharedList).toHaveBeenLastCalledWith(second);
    expect(router.dismissTo).toHaveBeenLastCalledWith('/warenkorb');
  } finally {
    mockFamily.sharedLists = [];
    mockFamily.limits = {};
  }
});
