import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';

import ListsScreen from '@/app/listen';
import { createInvite, type Household, type HouseholdLimit, type Member, type SharedList } from '@/lib/family';
import type { ShoppingList } from '@/state/app-state';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 740, scale: 3, fontScale: 1.3 }),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), dismissTo: jest.fn(), back: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/family', () => ({
  ...jest.requireActual('@/lib/family'),
  createInvite: jest.fn(async () => 'ABCD2345'),
}));
jest.mock('@/state/app-state', () => ({ useAppState: () => mockApp }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));

const own = { id: 'guest', name: 'Wocheneinkauf', emoji: '🛒', lines: [], checked: [], createdAt: '' };
const fullBasket = { ...own, id: 'weekend', name: 'Wochenende', lines: [{ productId: 'milk_15', quantity: 2 }] };
const groupBasket: ShoppingList = {
  ...fullBasket, id: 'group-basket', name: 'Teamkorb',
  shared: { householdId: 'team', listId: 'remote', owner: 'me' },
};

const home: Household = { id: 'team', kind: 'wg', name: 'Test-WG', emoji: '🏠' };
const emptyGroup: Household = { id: 'family', kind: 'familie', name: 'Testfamilie', emoji: '🍎' };
const mockApp = {
  lists: [own, fullBasket] as ShoppingList[], activeListId: own.id, setActiveList: jest.fn(), copyForShopping: jest.fn(),
};
const mockFamily = {
  session: null as { user: { id: string } } | null,
  households: [] as Household[],
  sharedLists: [] as SharedList[],
  members: [] as Member[],
  limits: {} as Record<string, HouseholdLimit>,
  isReadOnly: jest.fn(() => false),
  openSharedList: jest.fn(async () => undefined),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockApp.lists = [own, fullBasket];
  Object.assign(mockFamily, { session: null, households: [], sharedLists: [], members: [], limits: {} });
});

test('a guest sees two own baskets, their item counts and the selected basket, then opens the chosen basket tab', async () => {
  await render(<ListsScreen />);
  expect(screen.getByText('EIGENE KÖRBE')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /Wocheneinkauf.*0 Artikel/ })).toBeSelected();
  expect(screen.getByRole('button', { name: /Wochenende.*1 Artikel/ })).not.toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: /Wochenende.*1 Artikel/ }));
  expect(mockApp.setActiveList).toHaveBeenCalledWith('weekend');
  expect(router.dismissTo).toHaveBeenCalledWith('/warenkorb');

  await fireEvent.press(screen.getByRole('button', { name: 'Neuer Korb' }));
  expect(router.push).toHaveBeenCalledWith('/liste-bearbeiten');
  await fireEvent.press(screen.getByRole('button', { name: 'Gemeinsam einkaufen' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/liste-teilen/[id]', params: { id: 'guest' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Einladungscode eingeben' }));
  expect(router.push).toHaveBeenCalledWith('/familie/beitreten');
  expect(router.push).not.toHaveBeenCalledWith('/konto');
});

test('shared baskets show their group and partners, and a group with no basket is reachable and can invite', async () => {
  mockApp.lists = [own, groupBasket];
  mockFamily.session = { user: { id: 'me' } };
  mockFamily.households = [home, emptyGroup];
  mockFamily.members = [
    { householdId: home.id, userId: 'me', displayName: 'Ich', role: 'admin' },
    { householdId: home.id, userId: 'anna', displayName: 'Anna', role: 'mitglied' },
    { householdId: emptyGroup.id, userId: 'me', displayName: 'Ich', role: 'admin' },
  ];
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  try {
    await render(<ListsScreen />);
    expect(screen.getByText('1 Artikel · Test-WG · Gemeinsam mit Anna')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Test-WG.*2 Mitglieder.*1 gemeinsamer Korb/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: home.id } });
    await fireEvent.press(screen.getByRole('button', { name: /Testfamilie.*0 gemeinsame Körbe/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: emptyGroup.id } });
    await fireEvent.press(screen.getByRole('button', { name: /Neuer Korb.*Testfamilie/ }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/gruppenkorb/[id]', params: { id: emptyGroup.id } });

    await fireEvent.press(screen.getAllByRole('button', { name: /Mitglied einladen/ })[1]);
    await waitFor(() => expect(share).toHaveBeenCalledWith({ message: expect.stringMatching(/Testfamilie[\s\S]*ABCD2345/) }));
    expect(createInvite).toHaveBeenCalledTimes(1);
    expect(createInvite).toHaveBeenCalledWith(emptyGroup.id);
  } finally {
    share.mockRestore();
  }
});

test('at large text size the picker switches between own baskets and two groups without copying them', async () => {
  const secondGroupBasket: ShoppingList = {
    ...groupBasket, id: 'family-basket', name: 'Familienkorb',
    shared: { householdId: emptyGroup.id, listId: 'remote-family', owner: 'me' },
  };
  mockApp.lists = [own, groupBasket, secondGroupBasket];
  mockFamily.session = { user: { id: 'me' } };
  mockFamily.households = [home, emptyGroup];
  await render(<ListsScreen />);

  for (const [name, id] of [
    [/Teamkorb.*Test-WG/, groupBasket.id],
    [/Familienkorb.*Testfamilie/, secondGroupBasket.id],
    [/Wocheneinkauf.*0 Artikel/, own.id],
  ] as const) {
    await fireEvent.press(screen.getByRole('button', { name }));
    expect(mockApp.setActiveList).toHaveBeenLastCalledWith(id);
    expect(router.dismissTo).toHaveBeenLastCalledWith('/warenkorb');
  }
  expect(mockApp.copyForShopping).not.toHaveBeenCalled();
  expect(mockFamily.openSharedList).not.toHaveBeenCalled();
});
