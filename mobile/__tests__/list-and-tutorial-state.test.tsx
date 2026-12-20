import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

import ListsScreen from '@/app/listen';
import { getProduct } from '@/data/products';
import { planForList } from '@/lib/list-plan';

import {
  AppStateProvider, clearListContent, restore, showTutorialHint, TUTORIAL_VERSION, useAppState, type ShoppingList,
} from '@/state/app-state';
import { clearOftenBought, useOftenBought } from '@/lib/often-bought';
import type { CompletedTrip } from '@/lib/pricing';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/state/family-state', () => ({ useFamily: () => ({ session: null }) }));
jest.mock('expo-router', () => {
  const router = { back: jest.fn(), dismissTo: jest.fn(), push: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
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

  test('without a location the tutorial flags survive a restart', () => {
    const restored = restore({ storesFromOsm: false, onboarded: true, tutorialSeen: true });
    expect(restored.tutorialSeen).toBe(true);
    expect(restored.tutorialVersion).toBe(1);
  });
});

describe('restore: Netto stores from older versions', () => {
  test('a Netto store without a company was Netto Marken-Discount (the only Netto company back then)', () => {
    const branch = { key: 'b', chainId: 'netto' as const, address: 'Hauptstr. 1', latitude: 48.1, longitude: 9.1, distanceKm: 1 };
    const restored = restore({
      storesFromOsm: true, onboarded: true, lists: [list('a')], activeListId: 'a',
      branches: [branch, { ...branch, key: 'c', member: 'netto_dansk' }, { ...branch, key: 'd', chainId: 'lidl' }],
    });
    expect(restored.branches.map((item) => [item.key, item.member])).toEqual([['b', 'netto_md'], ['c', 'netto_dansk'], ['d', undefined]]);
  });

  test('saved markets stay standard chains: netto stays netto, a company id becomes its chain', () => {
    const restored = restore({
      storesFromOsm: true, onboarded: true, lists: [list('a'), list('b'), list('c')], activeListId: 'a',
      activeStoreIds: ['netto', 'lidl', 'netto_dansk' as never],
      planChoices: { a: { kind: 'store', storeId: 'netto_dansk' as never }, b: { kind: 'store', storeId: 'netto' }, c: { kind: 'store', storeId: 'dm' as never } },
    });
    expect(restored.activeStoreIds).toEqual(['netto', 'lidl']);
    expect(restored.planChoices).toEqual({ a: { kind: 'store', storeId: 'netto' }, b: { kind: 'store', storeId: 'netto' }, c: { kind: 'auto' } });
  });
});

describe('restore without stores („Standort später einrichten“)', () => {
  const trip: CompletedTrip = {
    id: 't1', listName: 'Wocheneinkauf', storeId: 'lidl', finishedAt: '2026-12-05T10:00:00.000Z', itemCount: 2, total: 4.5, estimatedSaving: 1.2, unpricedCount: 0,
  };

  test('keeps onboarding done and every user setting; only location and markets fall back', () => {
    const restored = restore({
      storesFromOsm: false,
      onboarded: true,
      lists: [list('a')],
      activeListId: 'a',
      favorites: ['coffee_500'],
      alarms: [{ productId: 'butter_250', targetPrice: 1.49, storeIds: ['lidl'], push: true }],
      trips: [trip],
      consent: { personalizedAds: false, analytics: true },
      notifications: { priceAlerts: false, cartChanges: true, weeklyOffers: false, weekday: 'Fr', quietHours: false },
      recentSearches: ['Milch', 'Butter'],
      inboxRead: ['alarm-1'],
      inboxDismissed: ['offer-2'],
      planChoices: { a: { kind: 'split' } },
      // Ältere Stände hatten Beispielmärkte und einen Beispielort ohne gesuchten Standort.
      location: { street: 'Beispielstr. 1', plz: '12345', city: 'Beispielstadt', radiusKm: 3, latitude: 48.5, longitude: 9 },
      activeStoreIds: ['lidl', 'aldi'],
    });

    expect(restored.onboarded).toBe(true);
    expect(restored.lists).toEqual([list('a')]);
    expect(restored.favorites).toEqual(['coffee_500']);
    expect(restored.alarms).toEqual([{ productId: 'butter_250', targetPrice: 1.49, storeIds: ['lidl'], push: true }]);
    expect(restored.trips).toEqual([trip]);
    expect(restored.consent).toEqual({ personalizedAds: false, analytics: true });
    expect(restored.notifications).toEqual({ priceAlerts: false, cartChanges: true, weeklyOffers: false, weekday: 'Fr', quietHours: false });
    expect(restored.recentSearches).toEqual(['Milch', 'Butter']);
    expect(restored.inboxRead).toEqual(['alarm-1']);
    expect(restored.inboxDismissed).toEqual(['offer-2']);
    expect(restored.planChoices).toEqual({ a: { kind: 'split' } });

    expect(restored.storesFromOsm).toBe(false);
    expect(restored.stores).toEqual([]);
    expect(restored.branches).toEqual([]);
    expect(restored.activeStoreIds).toEqual([]);
    expect(restored.location).toEqual({ street: '', plz: '', city: '', radiusKm: 5, latitude: 0, longitude: 0 });
  });

  test('a state from before onboarding existed still shows onboarding once', () => {
    expect(restore({ storesFromOsm: false }).onboarded).toBe(false);
    expect(restore({ storesFromOsm: true }).onboarded).toBe(true);
  });

  test('the onboarded flag survives a saved and reloaded app start without stores', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    await AsyncStorage.setItem('preisfuchs-state-v1', JSON.stringify({
      storesFromOsm: false, onboarded: true, recentSearches: ['Kaffee'], alarms: [{ productId: 'butter_250', targetPrice: 1.49, storeIds: [], push: false }],
    }));
    const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.onboarded).toBe(true);
    expect(result.current.recentSearches).toEqual(['Kaffee']);
    expect(result.current.alarms).toHaveLength(1);
    await AsyncStorage.clear();
  });
});

describe('AppStateProvider', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;

  test('clearList empties the active list by default and leaves other lists alone', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const firstId = result.current.activeListId;
    await act(async () => result.current.addToCart('butter_250'));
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

  test('a fresh install starts with an empty basket and no favorites', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.cart).toEqual([]);
    expect(result.current.favorites).toEqual([]);
    expect(result.current.lists).toHaveLength(1);
    expect(result.current.lists[0].name).toBe('Wocheneinkauf');
  });

  test('the basket tab counts different items, not the sum of quantities', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      result.current.createList('Grillabend', '🎉', [{ productId: 'pasta_500', quantity: 3 }, { productId: 'milk_15', quantity: 2 }]);
    });
    expect(result.current.cartCount).toBe(2);
    await act(async () => result.current.addToCart('pasta_500'));
    expect(result.current.cartCount).toBe(2);
    await act(async () => result.current.addToCart('butter_250'));
    expect(result.current.cartCount).toBe(3);
  });

  test.each([
    { kind: 'store', storeId: 'lidl' },
    { kind: 'cheapest' },
    { kind: 'single' },
  ] as const)('copies the strategy $kind and completes the copy while keeping the original', async (choice) => {
    const withLists = ({ children }: { children: ReactNode }) => (
      <AppStateProvider>{children}<ListsScreen /></AppStateProvider>
    );
    const { result } = await renderHook(() => useAppState(), { wrapper: withLists });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const savedLines = [{ productId: 'milk_15', quantity: 2 }, { productId: 'butter_250', quantity: 3 }];
    const otherLines = [{ productId: 'pasta_500', quantity: 4 }];
    let sourceId = '';
    let otherId = '';
    const shared = { listId: 'original-remote', householdId: 'family' };
    await act(async () => { sourceId = result.current.createList('Montags-Korb', '🛒', savedLines, shared); });
    await act(async () => {
      result.current.toggleChecked('milk_15');
      result.current.setPlanChoice(choice);
    });
    await act(async () => { otherId = result.current.createList('Vorrat', '🧺', otherLines); });

    await fireEvent.press(screen.getByRole('button', { name: 'Montags-Korb bearbeiten' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/liste-bearbeiten', params: { id: sourceId } });
    await fireEvent.press(screen.getByRole('button', { name: 'Für Einkauf kopieren, Montags-Korb' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/warenkorb');
    const copyId = result.current.activeListId;
    expect(copyId).not.toBe(sourceId);
    expect(copyId).not.toBe(otherId);
    expect(result.current.activeList).toMatchObject({ name: 'Montags-Korb (Einkauf)', lines: savedLines, checked: [] });
    expect(result.current.activeList.shared).toBeUndefined();
    expect(result.current.planChoice).toEqual(choice);

    const products = savedLines.map((line) => getProduct(line.productId)!);
    const plan = planForList(result.current.cart, products, ['lidl'])!;
    expect(plan.complete).toBe(true);
    await act(async () => {
      for (const { productId } of savedLines) result.current.toggleChecked(productId);
    });
    await act(async () => { expect(result.current.finishShopping(plan, products)).toBeDefined(); });
    expect(result.current.cart).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Für Einkauf kopieren, Montags-Korb' }));
    expect(result.current.activeListId).not.toBe(copyId);
    expect(result.current.activeList).toMatchObject({ name: 'Montags-Korb (Einkauf 2)', lines: savedLines, checked: [] });
    expect(result.current.lists.find(({ id }) => id === sourceId)).toMatchObject({ lines: savedLines, checked: ['milk_15'], shared });
    expect(result.current.lists.find(({ id }) => id === otherId)?.lines).toEqual(otherLines);
  });

  // „Oft gekauft“ auf Start (docs/UX_V3_EINFACH.md): zählt In-den-Korb und Abhaken, nur auf dem Gerät.
  test('adding and checking off count for „Oft gekauft“; un-checking does not; deleting all data clears it', async () => {
    await act(async () => clearOftenBought());
    const { result } = await renderHook(() => ({ app: useAppState(), counts: useOftenBought() }), { wrapper });
    await waitFor(() => expect(result.current.app.loaded).toBe(true));
    await act(async () => result.current.app.addToCart('milk_15'));
    await act(async () => result.current.app.toggleChecked('milk_15'));
    await act(async () => result.current.app.toggleChecked('milk_15'));
    expect(result.current.counts.milk_15).toMatchObject({ n: 2, checked: 1 });
    await act(async () => result.current.app.resetAllData());
    expect(result.current.counts).toEqual({});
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

describe('Fassung der Einführung und letzte Suchen', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;

  test('TUTORIAL_VERSION 4 (Karte „Gemeinsam einkaufen“): wer Fassung 3 kennt, bekommt den Hinweis erneut', () => {
    expect(TUTORIAL_VERSION).toBe(4);
    expect(showTutorialHint({ onboarded: true, tutorialVersion: 3 })).toBe('updated');
  });

  test('es bleiben die 8 letzten Suchen (wie Website und Konzept), neueste zuerst', async () => {
    const { result } = await renderHook(() => useAppState(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const terms = ['Milch', 'Butter', 'Eier', 'Brot', 'Käse', 'Äpfel', 'Nudeln', 'Reis', 'Kaffee', 'Tee'];
    for (const term of terms) await act(async () => result.current.addRecentSearch(term));
    expect(result.current.recentSearches).toEqual(['Tee', 'Kaffee', 'Reis', 'Nudeln', 'Äpfel', 'Käse', 'Brot', 'Eier']);
  });
});

describe('restore: radius steps', () => {
  const location = (radiusKm: number) => ({ street: '', plz: '12345', city: 'Musterstadt', radiusKm, latitude: 50, longitude: 10 });

  test('a stored radius outside 2/5/10/15/25 km becomes the nearest step', () => {
    expect(restore({ storesFromOsm: true, onboarded: true, location: location(30) }).location.radiusKm).toBe(25);
    expect(restore({ storesFromOsm: true, onboarded: true, location: location(1) }).location.radiusKm).toBe(2);
    expect(restore({ storesFromOsm: true, onboarded: true, location: location(10) }).location.radiusKm).toBe(10);
  });

  test('without a location the default of 5 km stays', () => {
    expect(restore({ storesFromOsm: false, onboarded: true }).location.radiusKm).toBe(5);
  });
});
