import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { RESULT_LAYOUT_KEY, useResultLayout } from '@/lib/result-layout';

test('the key and values match the website (korblo-view-v1, grid | list)', () => {
  expect(RESULT_LAYOUT_KEY).toBe('korblo-view-v1');
});

// Muss vor jeder Wahl laufen: der Speicher gilt für die ganze App.
test('without a stored choice the default is grid', async () => {
  const { result } = await renderHook(() => useResultLayout());
  await act(async () => AsyncStorage.getItem(RESULT_LAYOUT_KEY));
  expect(result.current[0]).toBe('grid');
});

test('a choice is saved under korblo-view-v1 and applies to two users of the hook at once', async () => {
  const first = await renderHook(() => useResultLayout());
  const second = await renderHook(() => useResultLayout());
  await act(async () => first.result.current[1]('list'));
  expect(first.result.current[0]).toBe('list');
  expect(second.result.current[0]).toBe('list');
  await waitFor(async () => expect(await AsyncStorage.getItem(RESULT_LAYOUT_KEY)).toBe('list'));

  await act(async () => second.result.current[1]('grid'));
  expect(first.result.current[0]).toBe('grid');
  await waitFor(async () => expect(await AsyncStorage.getItem(RESULT_LAYOUT_KEY)).toBe('grid'));
});

test('a stored list is read on start; unknown values count as grid', async () => {
  const read = async (stored: string) => {
    let layout = '';
    await jest.isolateModulesAsync(async () => {
      const loaded = require('@react-native-async-storage/async-storage');
      const storage = (loaded.default ?? loaded) as typeof AsyncStorage;
      await storage.setItem(RESULT_LAYOUT_KEY, stored);
      const store = require('@/lib/result-layout') as typeof import('@/lib/result-layout');
      await store.loadResultLayout();
      layout = store.getResultLayout();
    });
    return layout;
  };
  expect(await read('list')).toBe('list');
  expect(await read('kacheln')).toBe('grid');
});
