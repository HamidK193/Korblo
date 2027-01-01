import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import NewGroupBasketScreen from '@/app/gruppenkorb/[id]';
import { AppText } from '@/components/ui';
import type { Household, SharedList, loadHouseholdLimits } from '@/lib/family';
import { FamilyProvider, useFamily } from '@/state/family-state';

const mockGroups: Household[] = [
  { id: 'a', name: 'Gruppe Nord', kind: 'familie', emoji: '🏠' },
  { id: 'b', name: 'Gruppe Süd', kind: 'freunde', emoji: '🐝' },
];
let mockRemote: SharedList[];
const mockGroupLimits = jest.fn<ReturnType<typeof loadHouseholdLimits>, []>();
const mockCreateList = jest.fn();
const requestId = 'c0d293e9-01a0-4c79-be71-e7d51a633bd1';
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'c0d293e9-01a0-4c79-be71-e7d51a633bd1') }));
const mockCreateSharedList = jest.fn(async (householdId: string, name: string, emoji: string, id: string) => {
  mockRemote = [...mockRemote, { id, householdId, name, emoji }];
  return id;
});

jest.mock('@/state/app-state', () => ({
  useAppState: () => ({
    lists: [],
    listsReady: false,
    cloudMigrated: [],
    pendingCloudDeletes: [],
    createList: (...args: unknown[]) => mockCreateList(...args),
    setActiveList: jest.fn(),
    updateCloud: jest.fn(),
  }),
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (listener: (event: string, session: object) => void) => {
        void Promise.resolve().then(() => listener('INITIAL_SESSION', { user: { id: 'tester', email: 'tester@example.org' } }));
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: () => undefined,
  },
}));
jest.mock('@/lib/family', () => ({
  ...jest.requireActual('@/lib/family'),
  loadHouseholds: async () => ({ households: mockGroups, members: [] }),
  loadSharedLists: async () => mockRemote,
  loadHouseholdLimits: () => mockGroupLimits(),
  ensurePersonalHousehold: async () => 'personal-id',
  createSharedList: (householdId: string, name: string, emoji: string, id: string) => mockCreateSharedList(householdId, name, emoji, id),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const router = { dismissTo: jest.fn(), back: jest.fn() };
  return {
    router, useRouter: () => router, useLocalSearchParams: () => ({ id: 'b' }),
    useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
  };
});
jest.mock('@/components/sheet', () => ({
  SheetScroll: ({ children }: { children: ReactNode }) => children,
}));

function TestForm() {
  const { households, sharedLists } = useFamily();
  if (!households.length) return null;
  return (
    <>
      <NewGroupBasketScreen />
      {sharedLists.map((list) => <AppText key={list.id}>{list.householdId}/{list.name}</AppText>)}
    </>
  );
}

beforeEach(() => {
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
  jest.clearAllMocks();
  mockGroupLimits.mockReset().mockResolvedValue(undefined);
  mockRemote = [{ id: 'existing-id', householdId: 'a', name: 'Wochenkorb', emoji: '🛒' }];
});
afterEach(() => jest.restoreAllMocks());

test('confirms ad access only after a complete group refresh without Plus', async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((kind, listener) => {
    if (kind === 'change') listeners.push(listener as (state: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  const enter = (state: AppStateStatus) => {
    AppState.currentState = state;
    listeners.forEach((listener) => listener(state));
  };
  const value = Object.fromEntries(mockGroups.map(({ id }) => [id, {
    householdId: id, plus: false, members: 1, memberLimit: 2, lists: 1, listLimit: 1, liveListId: null,
  }]));
  mockGroupLimits.mockResolvedValue({ value, allWithoutPlus: true });
  const { result } = await renderHook(useFamily, { wrapper: FamilyProvider });
  await waitFor(() => expect(result.current.confirmedGroupsWithoutPlus).toBe(true));

  let finish!: (value: Awaited<ReturnType<typeof loadHouseholdLimits>>) => void;
  mockGroupLimits.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);

  const plus = { ...value, a: { ...value.a, plus: true } };
  mockGroupLimits.mockResolvedValueOnce({ value: plus, allWithoutPlus: false });
  await act(async () => { await result.current.refresh(); });
  await act(async () => { finish({ value, allWithoutPlus: true }); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);

  mockGroupLimits.mockResolvedValueOnce({ value: { a: value.a }, allWithoutPlus: true });
  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);

  mockGroupLimits.mockResolvedValueOnce(undefined);
  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);

  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(true);

  await act(async () => { enter('background'); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);
  mockGroupLimits.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  await act(async () => { enter('active'); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);
  await act(async () => { finish({ value: plus, allWithoutPlus: false }); });
  expect(result.current.confirmedGroupsWithoutPlus).toBe(false);
});

test('creates and activates a basket directly for the empty group, and refresh keeps it there', async () => {
  await render(<FamilyProvider><TestForm /></FamilyProvider>);
  expect(await screen.findByText('🐝 Gruppe Süd')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Erstellen' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Name des Korbs'), '  Abendessen  ');
  await fireEvent.press(screen.getByRole('button', { name: 'Erstellen' }));
  expect(await screen.findByText('b/Abendessen')).toBeOnTheScreen();
  expect(mockCreateSharedList).toHaveBeenCalledTimes(1);
  expect(mockCreateSharedList).toHaveBeenCalledWith('b', 'Abendessen', '🛒', requestId);
  expect(mockCreateList).toHaveBeenCalledTimes(1);
  expect(mockCreateList).toHaveBeenCalledWith('Abendessen', '🛒', [], expect.objectContaining({
    listId: requestId, householdId: 'b', owner: 'tester', personal: false,
  }));
  expect(router.dismissTo).toHaveBeenCalledWith('/warenkorb');
});

test('keeps the name after a server error and never creates a local private basket', async () => {
  mockCreateSharedList.mockRejectedValueOnce(new Error('Network request failed'));
  await render(<FamilyProvider><TestForm /></FamilyProvider>);
  await screen.findByText('🐝 Gruppe Süd');
  await fireEvent.changeText(screen.getByLabelText('Name des Korbs'), 'Abendessen');
  await fireEvent.press(screen.getByRole('button', { name: 'Erstellen' }));
  expect(await screen.findByText('Keine Verbindung. Versuch es gleich noch einmal.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Name des Korbs')).toHaveProp('value', 'Abendessen');
  expect(mockCreateList).not.toHaveBeenCalled();
  expect(router.dismissTo).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Erstellen' }));
  await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/warenkorb'));
  expect(mockCreateList).toHaveBeenCalledTimes(1);
  expect(mockCreateSharedList).toHaveBeenNthCalledWith(1, 'b', 'Abendessen', '🛒', requestId);
  expect(mockCreateSharedList).toHaveBeenNthCalledWith(2, 'b', 'Abendessen', '🛒', requestId);
  expect(randomUUID).toHaveBeenCalledTimes(1);
});
