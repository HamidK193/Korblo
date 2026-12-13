import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { AppStateProvider, isUntouchedSeed, restore, useAppState } from '@/state/app-state';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/prices', () => ({ ...jest.requireActual('@/lib/prices'), loadRealProducts: async () => [] }));

beforeEach(() => AsyncStorage.clear());

const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;

async function setup() {
  const hook = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(hook.result.current.loaded).toBe(true));
  return hook;
}

describe('account lists in the app state', () => {
  test('deleting an own account list queues the delete; group lists and local lists stay local', async () => {
    const { result } = await setup();
    let personalId = '';
    let groupId = '';
    let localId = '';
    await act(async () => {
      personalId = result.current.createList('Eigene', '🛒', [], { listId: 'r-1', householdId: 'hh-p', personal: true });
      groupId = result.current.createList('Familie', '🏠', [], { listId: 'g-1', householdId: 'hh-g' });
      localId = result.current.createList('Lokal', '🧺');
    });
    await act(async () => result.current.deleteList(personalId));
    await act(async () => result.current.deleteList(groupId));
    await act(async () => result.current.deleteList(localId));
    expect(result.current.pendingCloudDeletes).toEqual(['r-1']);
    expect(result.current.lists.map((list) => list.name)).toEqual(['Wocheneinkauf']);
  });

  test('copies kept after sign-out are deleted only on this device', async () => {
    const { result } = await setup();
    let copyId = '';
    await act(async () => {
      copyId = result.current.createList('Kopie', '🛒');
      result.current.updateCloud((state) => ({
        ...state,
        lists: state.lists.map((list) => (list.id === copyId ? { ...list, origin: { userId: 'user-a', listId: 'r-9' } } : list)),
      }));
    });
    await act(async () => result.current.deleteList(copyId));
    expect(result.current.pendingCloudDeletes).toEqual([]);
  });

  test('updateCloud never leaves the app without a list and fixes the active list', async () => {
    const { result } = await setup();
    await act(async () => result.current.updateCloud((state) => ({ ...state, lists: [] })));
    expect(result.current.lists).toHaveLength(1);
    let otherId = '';
    await act(async () => {
      otherId = result.current.createList('Zweite', '🎉');
    });
    const firstId = result.current.lists[0].id;
    await act(async () => result.current.updateCloud((state) => ({ ...state, lists: state.lists.filter((list) => list.id !== otherId), cloudMigrated: ['user-a'] })));
    expect(result.current.activeListId).toBe(firstId);
    expect(result.current.cloudMigrated).toEqual(['user-a']);
  });

  test('the demo list counts as untouched only until it is changed or linked', async () => {
    const { result } = await setup();
    const seed = result.current.lists[0];
    expect(isUntouchedSeed(seed)).toBe(true);
    expect(isUntouchedSeed({ ...seed, lines: [...seed.lines, { productId: 'coffee_500', quantity: 1 }] })).toBe(false);
    expect(isUntouchedSeed({ ...seed, shared: { listId: 'r-1', householdId: 'hh-p', personal: true } })).toBe(false);
    expect(isUntouchedSeed({ ...seed, name: 'Meine' })).toBe(false);
    // Bis 0.0.11 begann der Korb mit vier Beispielartikeln: auch diese Liste gilt als unverändert.
    const legacy = [
      { productId: 'butter_250', quantity: 1 }, { productId: 'milk_15', quantity: 2 },
      { productId: 'bananas_1kg', quantity: 1 }, { productId: 'pasta_500', quantity: 2 },
    ];
    expect(isUntouchedSeed({ ...seed, lines: legacy })).toBe(true);
    expect(isUntouchedSeed({ ...seed, lines: legacy.slice(1) })).toBe(false);
  });

  test('restore keeps the sync markers, also before a location is set', () => {
    const restored = restore({ storesFromOsm: false, cloudMigrated: ['user-a'], pendingCloudDeletes: ['r-1'] });
    expect(restored.cloudMigrated).toEqual(['user-a']);
    expect(restored.pendingCloudDeletes).toEqual(['r-1']);
    const older = restore({ storesFromOsm: true, onboarded: true });
    expect(older.cloudMigrated).toEqual([]);
    expect(older.pendingCloudDeletes).toEqual([]);
  });
});
