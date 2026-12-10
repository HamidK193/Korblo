jest.mock('@/lib/supabase', () => ({ supabase: null }));

import { currentCoordinates } from '@/lib/locate';
import { priceStatusDetail, priceStatusFooter, priceStatusNote } from '@/lib/price-status';
import { TimeoutError, withTimeout } from '@/lib/timeout';
import { fetchPrices } from '@/state/app-state';

const never = <T,>() => new Promise<T>(() => undefined);

describe('withTimeout', () => {
  afterEach(() => jest.useRealTimers());

  test('passes results and errors through before the limit', async () => {
    await expect(withTimeout(Promise.resolve(5), 1000)).resolves.toBe(5);
    await expect(withTimeout(Promise.reject(new Error('kaputt')), 1000)).rejects.toThrow('kaputt');
  });

  test('rejects with TimeoutError after the limit and calls onTimeout once', async () => {
    jest.useFakeTimers();
    const onTimeout = jest.fn();
    const result = withTimeout(never<number>(), 12_000, onTimeout);
    jest.advanceTimersByTime(11_999);
    expect(onTimeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await expect(result).rejects.toBeInstanceOf(TimeoutError);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});

describe('fetchPrices', () => {
  test('a hanging price request is aborted and falls back to the cache', async () => {
    let signal: AbortSignal | undefined;
    const status = await fetchPrices({ loadedAt: '2026-12-08T10:00:00.000Z', products: [], reviewedImages: true }, (abort) => {
      signal = abort;
      return never();
    }, 20);
    expect(status).toEqual({ kind: 'cached', loadedAt: '2026-12-08T10:00:00.000Z' });
    expect(signal?.aborted).toBe(true);
  });

  test('without cache the app shows demo data (offline), without server config plain demo', async () => {
    await expect(fetchPrices(undefined, () => never(), 20)).resolves.toEqual({ kind: 'offline' });
    await expect(fetchPrices(undefined, async () => [], 20)).resolves.toEqual({ kind: 'demo' });
  });
});

describe('currentCoordinates', () => {
  const position = (latitude: number) => ({ coords: { latitude, longitude: 9 }, timestamp: 0 }) as never;
  afterEach(() => jest.useRealTimers());

  test('uses a recent last position without waiting for GPS', async () => {
    const getCurrentPositionAsync = jest.fn(never);
    const coords = await currentCoordinates({ getLastKnownPositionAsync: async () => position(50), getCurrentPositionAsync });
    expect(coords).toEqual({ latitude: 50, longitude: 9 });
    expect(getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  test('asks only for the approximate position (Balanced), never for precise GPS', async () => {
    const getCurrentPositionAsync = jest.fn(async () => position(48));
    await expect(currentCoordinates({ getLastKnownPositionAsync: async () => null, getCurrentPositionAsync }))
      .resolves.toEqual({ latitude: 48, longitude: 9 });
    expect(getCurrentPositionAsync).toHaveBeenCalledTimes(1);
    expect(getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3 });
  });

  test('after 10 s without a position it falls back to the last known one', async () => {
    jest.useFakeTimers();
    const getLastKnownPositionAsync = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(position(47));
    const result = currentCoordinates({ getLastKnownPositionAsync, getCurrentPositionAsync: never });
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toEqual({ latitude: 47, longitude: 9 });
  });

  test('fails after the limit when there is no position at all', async () => {
    jest.useFakeTimers();
    const result = currentCoordinates({ getLastKnownPositionAsync: async () => null, getCurrentPositionAsync: never });
    const settled = expect(result).rejects.toBeInstanceOf(TimeoutError);
    await jest.advanceTimersByTimeAsync(10_000);
    await settled;
  });
});

test('price status texts follow the loaded data, demo wording only for demo data', () => {
  const live = { kind: 'live' as const, loadedAt: '2026-12-09T09:30:00.000Z' };
  expect(priceStatusDetail(live)).toBe('geladen 09.12.26');
  expect(priceStatusFooter(live)).toBe('Preisbeobachtungen');
  expect(priceStatusNote(live)).not.toMatch(/Demo|Stand/);
  expect(priceStatusDetail({ kind: 'cached', loadedAt: '2026-12-08T09:30:00.000Z' })).toBe('gespeichert 08.12.26');
  expect(priceStatusFooter({ kind: 'demo' })).toBe('Demo-Preise');
  expect(priceStatusNote({ kind: 'demo' })).toMatch(/Demo-Daten/);
  expect(priceStatusDetail({ kind: 'offline' })).toBe('Demo');
});
