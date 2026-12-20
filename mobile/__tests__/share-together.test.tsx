import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';

import { createInvite, inviteMessage, PLUS_REQUIRED_TEXT } from '@/lib/family';
import { clearShareHint, SHARE_HINT_KEY } from '@/lib/share-hint';

// Blatt „Korb teilen“ nach docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 2.

type Link = { listId: string; householdId: string };
const lines = [{ productId: 'milk', quantity: 2 }, { productId: 'bread', quantity: 1 }];
const mockList = { id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines, checked: [] as string[], createdAt: '2026-12-01', shared: undefined as Link | undefined };
const mockApp = { lists: [mockList], activeListId: 'l1' };
const mockFamily = {
  session: null as null | { user: { id: string; email: string } },
  households: [] as { id: string; name: string; emoji: string; kind: string }[],
  members: [] as { householdId: string; userId: string; displayName: string; role: string }[],
  limits: {} as Record<string, { householdId: string; plus: boolean; members: number; memberLimit: number; lists: number; listLimit: number | null; liveListId: string | null }>,
  loading: false,
  personalHouseholdId: undefined as string | undefined,
  createGroup: jest.fn(async () => 'new-group'),
  shareListWithGroup: jest.fn(async () => undefined),
};
let mockParams: { id: string; start?: string } = { id: 'l1' };
const products: Record<string, { id: string; name: string; brand: string; packageSize: string }> = {
  milk: { id: 'milk', name: 'Milch', brand: '', packageSize: '1 l' },
  bread: { id: 'bread', name: 'Brot', brand: '', packageSize: '500 g' },
};

jest.mock('@/state/app-state', () => ({ useAppState: () => mockApp }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/lib/family', () => ({ ...jest.requireActual('@/lib/family'), createInvite: jest.fn(async () => 'CODE12') }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/use-basket', () => ({ useBasketProducts: () => ({ products: [], find: () => undefined, loading: false }) }));
jest.mock('@/lib/catalog', () => ({ hydrateCatalogProducts: async () => undefined }));
jest.mock('@/data/products', () => ({ getProduct: (id: string) => products[id] }));
jest.mock('@/components/sheet', () => ({
  SheetScroll: ({ children, ...props }: { children: React.ReactNode }) => {
    const React = require('react');
    return React.createElement(require('react-native').ScrollView, props, children);
  },
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
}));

import ShareListScreen, { COPY_TEXT, TOGETHER_TEXT } from '@/app/liste-teilen/[id]';

const share = jest.spyOn(Share, 'share');
const signIn = () => {
  mockFamily.session = { user: { id: 'me', email: 'anna@example.de' } };
  mockFamily.personalHouseholdId = 'p1';
  // Nach der Anmeldung liegt der Korb im Konto (persönlicher Haushalt).
  mockList.shared = { listId: 's1', householdId: 'p1' };
};
const together = () => fireEvent.press(screen.getByRole('button', { name: 'Gemeinsam bearbeiten' }));

beforeEach(() => {
  clearShareHint();
  share.mockReset().mockResolvedValue({ action: Share.sharedAction });
  jest.mocked(createInvite).mockClear();
  jest.mocked(router.push).mockClear();
  jest.mocked(router.back).mockClear();
  mockFamily.createGroup.mockClear();
  mockFamily.shareListWithGroup.mockReset().mockResolvedValue(undefined);
  Object.assign(mockFamily, { session: null, households: [], members: [], limits: {}, loading: false, personalHouseholdId: undefined });
  mockList.shared = undefined;
  mockParams = { id: 'l1' };
});

test('the joint way comes first: „Gemeinsam bearbeiten“ with its sentence, then „Als Kopie senden“', async () => {
  await render(<ShareListScreen />);
  expect(screen.getByText('Korb teilen')).toBeOnTheScreen();
  expect(TOGETHER_TEXT).toBe('Lade Partner, Familie oder WG ein. Neue Artikel und Haken seht ihr sofort. Zu zweit kostenlos.');
  expect(COPY_TEXT).toBe('Spätere Änderungen kommen nicht an.');
  const json = JSON.stringify(screen.toJSON());
  const order = ['"Gemeinsam bearbeiten"', TOGETHER_TEXT, '"Als Kopie senden"', COPY_TEXT].map((text) => json.indexOf(text));
  expect(order.every((index, position) => index > -1 && (position === 0 || index > order[position - 1]))).toBe(true);
  // Keine graue Karte „Mehr“ zu „Familie & Gruppen“ mehr.
  expect(screen.queryByText('Mehr')).not.toBeOnTheScreen();
});

test('„Als Kopie senden“ shares the text with the link, as before', async () => {
  await render(<ShareListScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Als Kopie senden' }));
  expect(share).toHaveBeenCalledWith({
    message: '🛒 Wocheneinkauf\n• 2 × Milch (1 l)\n• 1 × Brot (500 g)\n\nIn Korblo öffnen: https://korblo.de/app/?cart=milk:2,bread:1',
  });
});

test('without an account it goes to the login and then straight on: „Mein Haushalt“, the Korb, the invitation', async () => {
  const view = await render(<ShareListScreen />);
  await together();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/konto'));
  expect(screen.getByRole('button', { name: 'Wird vorbereitet …' })).toBeDisabled();
  expect(mockFamily.createGroup).not.toHaveBeenCalled();

  signIn();
  await view.rerender(<ShareListScreen />);
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(mockFamily.createGroup).toHaveBeenCalledWith('Mein Haushalt', 'familie', '🏠', 'anna');
  expect(mockFamily.shareListWithGroup).toHaveBeenCalledWith(mockList, 'new-group');
  expect(createInvite).toHaveBeenCalledWith('new-group');
  expect(share).toHaveBeenCalledWith({ message: inviteMessage('Mein Haushalt', 'CODE12') });
  expect(inviteMessage('Mein Haushalt', 'CODE12')).toContain('https://korblo.de/einladung/?einladung=CODE12');
  // Eine erfolgreiche Einladung blendet die Hinweis-Karte im Korb dauerhaft aus.
  expect(await AsyncStorage.getItem(SHARE_HINT_KEY)).toBe('1');
  expect(router.push).toHaveBeenCalledTimes(1);
});

test('signed in with one group: the Korb goes into it, no new group', async () => {
  signIn();
  mockFamily.households = [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' }];
  mockFamily.members = [{ householdId: 'h1', userId: 'me', displayName: 'Ich', role: 'admin' }];
  await render(<ShareListScreen />);
  await together();
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: inviteMessage('Familie Test', 'CODE12') }));
  expect(mockFamily.createGroup).not.toHaveBeenCalled();
  expect(mockFamily.shareListWithGroup).toHaveBeenCalledWith(mockList, 'h1');
});

test('signed in with several groups: the group is chosen first', async () => {
  signIn();
  mockFamily.households = [
    { id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' },
    { id: 'h2', name: 'Grillabend', emoji: '🎉', kind: 'freunde' },
  ];
  await render(<ShareListScreen />);
  await together();
  await waitFor(() => expect(screen.getByText('GRUPPE WÄHLEN')).toBeOnTheScreen());
  expect(mockFamily.shareListWithGroup).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('🎉 Grillabend'));
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: inviteMessage('Grillabend', 'CODE12') }));
  expect(mockFamily.shareListWithGroup).toHaveBeenCalledWith(mockList, 'h2');
  expect(mockFamily.createGroup).not.toHaveBeenCalled();
});

test('a Korb already in a group: only the invitation', async () => {
  signIn();
  mockList.shared = { listId: 's1', householdId: 'h2' };
  mockFamily.households = [
    { id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' },
    { id: 'h2', name: 'Grillabend', emoji: '🎉', kind: 'freunde' },
  ];
  await render(<ShareListScreen />);
  await together();
  await waitFor(() => expect(createInvite).toHaveBeenCalledWith('h2'));
  expect(mockFamily.shareListWithGroup).not.toHaveBeenCalled();
  expect(screen.queryByText('GRUPPE WÄHLEN')).not.toBeOnTheScreen();
});

test('limits without Plus stay as before: the Plus note', async () => {
  signIn();
  mockFamily.households = [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' }];
  mockFamily.shareListWithGroup.mockRejectedValue(new Error('plus_required'));
  await render(<ShareListScreen />);
  await together();
  expect(await screen.findByText(PLUS_REQUIRED_TEXT)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Korblo Plus ansehen' })).toBeOnTheScreen();
  expect(share).not.toHaveBeenCalled();
  expect(router.back).not.toHaveBeenCalled();
});

test('a full group without Plus: the Korb is shared, no invitation, the Plus note', async () => {
  signIn();
  mockFamily.households = [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' }];
  mockFamily.members = ['me', 'u2'].map((userId) => ({ householdId: 'h1', userId, displayName: userId, role: 'mitglied' }));
  mockFamily.limits = { h1: { householdId: 'h1', plus: false, members: 2, memberLimit: 2, lists: 0, listLimit: 1, liveListId: null } };
  await render(<ShareListScreen />);
  await together();
  expect(await screen.findByText(PLUS_REQUIRED_TEXT)).toBeOnTheScreen();
  expect(mockFamily.shareListWithGroup).toHaveBeenCalledWith(mockList, 'h1');
  expect(createInvite).not.toHaveBeenCalled();
});

test('„Jemanden einladen“ on the hint card (start=gemeinsam) starts right away', async () => {
  signIn();
  mockParams = { id: 'l1', start: 'gemeinsam' };
  await render(<ShareListScreen />);
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: inviteMessage('Mein Haushalt', 'CODE12') }));
});

test('while the groups load, nothing is created yet', async () => {
  signIn();
  mockFamily.loading = true;
  const view = await render(<ShareListScreen />);
  await together();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(mockFamily.createGroup).not.toHaveBeenCalled();
  mockFamily.loading = false;
  mockFamily.households = [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' }];
  await view.rerender(<ShareListScreen />);
  await waitFor(() => expect(mockFamily.shareListWithGroup).toHaveBeenCalledWith(mockList, 'h1'));
  expect(mockFamily.createGroup).not.toHaveBeenCalled();
});
