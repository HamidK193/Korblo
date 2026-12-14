import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Product } from '@/data/products';
import { openStartGate, resetStartGate, waitForStartGate } from '@/lib/start-gate';
import { AppStateProvider, useAppState } from '@/state/app-state';

// Mit Standort wartet die große Preisabfrage auf die Startreihen (start_page): 3 s nach der Antwort, sofort nach
// einem Fehler oder beim Öffnen eines Produkts, spätestens nach 10 s (docs/APP_ABGLEICH.md „Start“).

const mockLoadRealProducts = jest.fn(async (): Promise<Product[]> => []);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/prices', () => ({ ...jest.requireActual('@/lib/prices'), loadRealProducts: () => mockLoadRealProducts() }));

const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;
const saveState = (storesFromOsm: boolean) => AsyncStorage.setItem('preisfuchs-state-v1', JSON.stringify({
  storesFromOsm, onboarded: true, location: { street: '', plz: '20095', city: 'Hamburg', radiusKm: 5, latitude: 53.56, longitude: 9.99 },
  stores: [], branches: [], activeStoreIds: ['lidl'],
}));

beforeEach(async () => {
  resetStartGate();
  await AsyncStorage.clear();
  mockLoadRealProducts.mockClear();
});

test('the gate opens 3 s after the answer, at once after an error, at the latest after 10 s', async () => {
  jest.useFakeTimers();
  try {
    let done = false;
    void waitForStartGate().then(() => { done = true; });
    openStartGate(3_000);
    await act(async () => { await jest.advanceTimersByTimeAsync(2_999); });
    expect(done).toBe(false);
    await act(async () => { await jest.advanceTimersByTimeAsync(1); });
    expect(done).toBe(true);

    resetStartGate();
    let late = false;
    void waitForStartGate().then(() => { late = true; });
    await act(async () => { await jest.advanceTimersByTimeAsync(9_999); });
    expect(late).toBe(false);
    await act(async () => { await jest.advanceTimersByTimeAsync(1); });
    expect(late).toBe(true);

    resetStartGate();
    openStartGate();
    let now = false;
    await waitForStartGate().then(() => { now = true; });
    expect(now).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test('with a location all prices load only after Start opened the gate', async () => {
  await saveState(true);
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  expect(mockLoadRealProducts).not.toHaveBeenCalled();
  await act(async () => openStartGate());
  await waitFor(() => expect(mockLoadRealProducts).toHaveBeenCalledTimes(1));
});

test('without a location all prices load at once, as before', async () => {
  await saveState(false);
  const { result } = await renderHook(() => useAppState(), { wrapper });
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await waitFor(() => expect(mockLoadRealProducts).toHaveBeenCalledTimes(1));
});
