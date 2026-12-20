import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { initials, sharedWithText } from '@/lib/family';
import { showShareHint } from '@/lib/share-hint';

// docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 3 und 4: Regeln und die Start-Karte „Dein Korb“.

const lines = [{ productId: 'a', quantity: 1 }, { productId: 'b', quantity: 1 }];
const mockApp = {
  cart: lines,
  lists: [{ id: 'l1', name: 'Wocheneinkauf', emoji: '🛒', lines, checked: [], createdAt: '2026-12-01', shared: { listId: 's1', householdId: 'h1' } }],
  activeListId: 'l1',
  getStore: (id: string) => ({ id, name: id }),
};
const mockFamily = {
  session: { user: { id: 'me' } },
  personalHouseholdId: 'p1',
  households: [{ id: 'h1', name: 'Familie Test', emoji: '🏠', kind: 'familie' }],
  members: [
    { householdId: 'h1', userId: 'me', displayName: 'Ich', role: 'admin' },
    { householdId: 'h1', userId: 'u2', displayName: 'Anna', role: 'mitglied' },
  ],
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockApp }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/state/plus-state', () => ({ usePlus: () => ({ active: false }) }));
jest.mock('@/lib/use-basket', () => ({
  useListPlan: () => ({ plan: undefined, products: [], loading: false }),
  usePricedProducts: () => ({ products: [], loading: false }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), navigate: jest.fn() };
  return { router, useRouter: () => router };
});

import { HomeBasket } from '@/components/home-basket';

test('„Gemeinsam mit Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“; before anyone joined, the group', () => {
  expect(sharedWithText(['Anna'])).toBe('Gemeinsam mit Anna');
  expect(sharedWithText(['Anna', 'Ben', 'Cem'])).toBe('Gemeinsam mit Anna und 2 weiteren');
  expect(sharedWithText([], { name: 'Mein Haushalt', emoji: '🏠' })).toBe('Gemeinsam mit 🏠 Mein Haushalt');
  expect(sharedWithText([])).toBe('Gemeinsam mit deiner Gruppe');
});

test('initials for the small circles', () => {
  expect(initials('Anna')).toBe('A');
  expect(initials('anna.mueller')).toBe('AM');
  expect(initials('Ben Carl Dreher')).toBe('BC');
  expect(initials('  ')).toBe('?');
});

test('the hint card: from 3 articles, not shared, not closed, never next to another hint', () => {
  const base = { itemCount: 3, shared: false, dismissed: false, otherHint: false };
  expect(showShareHint(base)).toBe(true);
  expect(showShareHint({ ...base, itemCount: 2 })).toBe(false);
  expect(showShareHint({ ...base, shared: true })).toBe(false);
  expect(showShareHint({ ...base, dismissed: true })).toBe(false);
  // Gespeicherter Stand noch nicht gelesen: lieber keine Karte als ein Aufblitzen.
  expect(showShareHint({ ...base, dismissed: undefined })).toBe(false);
  expect(showShareHint({ ...base, otherHint: true })).toBe(false);
});

test('Start „Dein Korb“ shows „Gemeinsam mit Anna“ with initials for a shared Korb', async () => {
  await render(<HomeBasket />);
  const together = screen.getByRole('button', { name: 'Gemeinsam mit Anna' });
  expect(within(together).getByText('A')).toBeOnTheScreen();
  await fireEvent.press(together);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: 'h1' } });
});

test('Start „Dein Korb“ without sharing: no such line', async () => {
  const saved = mockApp.lists[0].shared;
  mockApp.lists[0].shared = { listId: 's1', householdId: 'p1' };
  try {
    await render(<HomeBasket />);
    expect(screen.getByText('Dein Korb')).toBeOnTheScreen();
    expect(screen.queryByText(/^Gemeinsam mit/)).not.toBeOnTheScreen();
  } finally {
    mockApp.lists[0].shared = saved;
  }
});
