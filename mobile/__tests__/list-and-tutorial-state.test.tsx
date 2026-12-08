import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import {
  AppStateProvider, clearListContent, restore, showTutorialHint, TUTORIAL_VERSION, useAppState, type ShoppingList,
} from '@/state/app-state';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/prices', () => ({ ...jest.requireActual('@/lib/prices'), loadRealProducts: async () => [] }));

const list = (id: string, overrides: Partial<ShoppingList> = {}): ShoppingList => ({
  id,
  name: id,
  emoji: '🛒',
  lines: [{ productId: 'milk_15', quantity: 2 }, { productId: 'butter_250', quantity: 1 }],
  checked: ['butter_250'],
  createdAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

describe('clearListContent', () => {
  test('empties lines and checks of the given list only and keeps the list', () => {
    const shared = { listId: 'srv-1', householdId: 'hh-1' };
    const before = [list('a', { shared }), list('b')];
    const after = clearListContent(before, 'a');
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual({ ...before[0], lines: [], checked: [] });
    expect(after[0].shared).toEqual(shared);
    expect(after[1]).toBe(before[1]);
  });

  test('an unknown list id changes nothing', () => {
    const before = [list('a')];
    expect(clearListContent(before, 'x')).toEqual(before);
  });
});

describe('tutorial flag', () => {
  test('already onboarded users keep skipping onboarding and get the one-time hint', () => {
    const restored = restore({ storesFromOsm: true, onboarded: true, lists: [list('a')], activeListId: 'a' });
    expect(restored.onboarded).toBe(true);
    expect(restored.tutorialSeen).toBe(false);
    expect(restored.tutorialVersion).toBe(0);
    expect(showTutorialHint(restored)).toBe('new');
  });

  test('the hint stays away once the current tutorial was seen or offered, and during onboarding', () => {
    expect(showTutorialHint({ onboarded: true, tutorialVersion: TUTORIAL_VERSION })).toBe(false);
    expect(showTutorialHint({ onboarded: false, tutorialVersion: 0 })).toBe(false);
    const restored = restore({
      storesFromOsm: true, onboarded: true, tutorialSeen: true, tutorialVersion: TUTORIAL_VERSION, lists: [list('a')], activeListId: 'a',
    });
    expect(showTutorialHint(restored)).toBe(false);
  });

  test('who only saw the first version gets the hint once more as „updated“', () => {
    const restored = restore({ storesFromOsm: true, onboarded: true, tutorialSeen: true, lists: [list('a')], activeListId: 'a' });
    expect(restored.tutorialVersion).toBe(1);
    expect(showTutorialHint(restored)).toBe('updated');
  });

  test('without a location the flag survives the restart of onboarding', () => {
    const restored = restore({ storesFromOsm: false, onboarded: true, tutorialSeen: true });
    expect(restored.onboarded).toBe(false);
    expect(restored.tutorialSeen).toBe(true);
    expect(restored.tutorialVersion).toBe(1);
  });
});

describe('AppStateProvider', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;

  test('clearList empties the active list by default and leaves other lists alone', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const firstId = result.current.activeListId;
    await act(async () => {
      result.current.createList('Party', '🎉', [{ productId: 'pasta_500', quantity: 3 }]);
    });
    const partyId = result.current.activeListId;
    await act(async () => result.current.setActiveList(firstId));
    expect(result.current.cart.length).toBeGreaterThan(0);

    await act(async () => result.current.clearList());
    expect(result.current.cart).toEqual([]);
    expect(result.current.checked).toEqual([]);
    expect(result.current.lists.map((item) => item.id)).toEqual([firstId, partyId]);
    expect(result.current.lists.find((item) => item.id === partyId)?.lines).toEqual([{ productId: 'pasta_500', quantity: 3 }]);

    await act(async () => result.current.clearList(partyId));
    expect(result.current.lists.find((item) => item.id === partyId)?.lines).toEqual([]);
  });

  test('markTutorialSeen ends the hint for good', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => result.current.completeOnboarding());
    expect(result.current.tutorialHint).toBe('new');
    await act(async () => result.current.markTutorialSeen());
    expect(result.current.tutorialSeen).toBe(true);
    expect(result.current.tutorialVersion).toBe(TUTORIAL_VERSION);
    expect(result.current.tutorialHint).toBe(false);
  });
});
