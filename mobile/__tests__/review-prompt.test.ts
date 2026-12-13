import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

import {
  hasPendingReview, markShoppingClosed, markShoppingDone, maybeRequestReview, REVIEW_STORAGE_KEY, shouldAskForReview, takePendingReview,
} from '@/lib/review-prompt';

const now = new Date('2026-12-13T10:00:00.000Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test('asks only from the second completed purchase on', () => {
  expect(shouldAskForReview(0, undefined, now)).toBe(false);
  expect(shouldAskForReview(1, undefined, now)).toBe(false);
  expect(shouldAskForReview(2, undefined, now)).toBe(true);
  expect(shouldAskForReview(7, undefined, now)).toBe(true);
});

test('at least 122 days since the last request (at most three in twelve months), like the iPhone', () => {
  expect(shouldAskForReview(5, daysAgo(30), now)).toBe(false);
  expect(shouldAskForReview(5, daysAgo(121), now)).toBe(false);
  expect(shouldAskForReview(5, daysAgo(122), now)).toBe(true);
});

test('a request in the future counts like one just now; a broken date like none', () => {
  expect(shouldAskForReview(5, daysAgo(-3), now)).toBe(false);
  expect(shouldAskForReview(5, 'kaputt', now)).toBe(true);
});

test('maybeRequestReview asks the system once and remembers only the time', async () => {
  expect(await maybeRequestReview(2, now)).toBe(true);
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
  expect(JSON.parse((await AsyncStorage.getItem(REVIEW_STORAGE_KEY)) ?? '{}')).toEqual({ lastRequest: now.toISOString() });
  expect(await maybeRequestReview(3, new Date(now.getTime() + 60_000))).toBe(false);
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1);
});

test('after the first purchase, or without the system dialog, nothing happens and nothing is stored', async () => {
  expect(await maybeRequestReview(1, now)).toBe(false);
  (StoreReview.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
  expect(await maybeRequestReview(2, now)).toBe(false);
  expect(StoreReview.requestReview).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(REVIEW_STORAGE_KEY)).toBeNull();
});

test('pending request: once per finished purchase, only within five seconds after „Einkauf erledigt!“ closed', () => {
  markShoppingClosed(1_000);
  expect(hasPendingReview(1_000)).toBe(false);

  markShoppingDone();
  expect(hasPendingReview(0)).toBe(true);
  expect(takePendingReview(0)).toBe(false);
  markShoppingClosed(10_000);
  expect(takePendingReview(11_000)).toBe(true);
  expect(takePendingReview(11_500)).toBe(false);

  markShoppingDone();
  markShoppingClosed(20_000);
  expect(hasPendingReview(26_000)).toBe(false);
  expect(takePendingReview(26_000)).toBe(false);
});
