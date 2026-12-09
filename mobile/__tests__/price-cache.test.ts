jest.mock('@/lib/supabase', () => ({ supabase: null }));

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Product } from '@/data/products';
import { LEGACY_PRICE_CACHE_KEY, PRICE_CACHE_FILE, readStoredPriceCache, writeStoredPriceCache } from '@/lib/price-cache';
import { fetchPrices } from '@/state/app-state';

const { mockFileSystem } = jest.requireMock<typeof import('./mocks/expo-file-system')>('expo-file-system');

const FILE = `file:///data/user/0/de.korblo.app/files/${PRICE_CACHE_FILE}`;
const TEMP = `${FILE}.tmp`;

const product: Product = {
  id: 'cache-test-milk', name: 'TEST Milch', brand: 'TEST', categoryId: 'molkerei-eier', packageSize: '1 l',
  unitAmount: 1, unit: 'l', imageUrl: '', history: [],
  prices: [{ storeId: 'lidl', price: 0.99, source: 'Open Prices', observedAt: '2026-12-03', demo: false }],
};

const failingLoad = async (): Promise<Product[]> => {
  throw new Error('offline');
};

let warn: jest.SpyInstance;

beforeEach(async () => {
  mockFileSystem.reset();
  await AsyncStorage.clear();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

test('round trip: loaded prices are written as a file and used without a connection', async () => {
  const live = await fetchPrices(undefined, async () => [product], 1000);
  expect(live.kind).toBe('live');

  const offline = await fetchPrices(undefined, failingLoad, 1000);
  expect(offline).toEqual({ kind: 'cached', loadedAt: live.loadedAt });
  expect(JSON.parse(mockFileSystem.files.get(FILE) ?? '{}').products[0].id).toBe(product.id);
  expect(mockFileSystem.files.has(TEMP)).toBe(false);
  // Nichts mehr in AsyncStorage.
  expect(await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY)).toBeNull();
});

test('an existing AsyncStorage cache moves into the file once and the entry is removed', async () => {
  const legacy = JSON.stringify({ loadedAt: '2026-12-01T08:00:00.000Z', products: [product], reviewedImages: true });
  await AsyncStorage.setItem(LEGACY_PRICE_CACHE_KEY, legacy);

  await expect(readStoredPriceCache()).resolves.toBe(legacy);
  expect(mockFileSystem.files.get(FILE)).toBe(legacy);
  expect(await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY)).toBeNull();

  // Danach kommt der Stand aus der Datei, auch für die App ohne Verbindung.
  const getItem = jest.mocked(AsyncStorage.getItem);
  getItem.mockClear();
  await expect(fetchPrices(undefined, failingLoad, 1000)).resolves.toEqual({ kind: 'cached', loadedAt: '2026-12-01T08:00:00.000Z' });
  expect(getItem).not.toHaveBeenCalled();
});

test('if the file cannot be written during migration, the old entry stays for the next start', async () => {
  const legacy = JSON.stringify({ loadedAt: '2026-12-01T08:00:00.000Z', products: [product] });
  await AsyncStorage.setItem(LEGACY_PRICE_CACHE_KEY, legacy);
  mockFileSystem.fail('write');

  await expect(readStoredPriceCache()).resolves.toBe(legacy);
  expect(await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY)).toBe(legacy);
  expect(mockFileSystem.files.size).toBe(0);
  expect(warn).toHaveBeenCalled();
});

test('an unreadable old entry (too big on Android) is removed and the app continues without cache', async () => {
  await AsyncStorage.setItem(LEGACY_PRICE_CACHE_KEY, 'x');
  // Mock-Funktion des AsyncStorage-Mocks: nur der nächste Aufruf scheitert.
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('Row too big to fit into CursorWindow'));

  await expect(fetchPrices(undefined, failingLoad, 1000)).resolves.toEqual({ kind: 'offline' });
  expect(await AsyncStorage.getItem(LEGACY_PRICE_CACHE_KEY)).toBeNull();
});

test('a failed write keeps the previous cache and leaves no temporary file', async () => {
  await expect(writeStoredPriceCache('alt')).resolves.toBe(true);

  mockFileSystem.fail('write');
  await expect(writeStoredPriceCache('neu')).resolves.toBe(false);
  expect(mockFileSystem.files.get(FILE)).toBe('alt');
  expect(mockFileSystem.files.has(TEMP)).toBe(false);

  mockFileSystem.fail('write', false);
  mockFileSystem.fail('move');
  await expect(writeStoredPriceCache('neu')).resolves.toBe(false);
  await expect(readStoredPriceCache()).resolves.toBe('alt');
  expect(mockFileSystem.files.has(TEMP)).toBe(false);
  expect(warn).toHaveBeenCalledTimes(2);
});

test('live prices still show when the cache cannot be saved', async () => {
  mockFileSystem.fail('write');
  await expect(fetchPrices(undefined, async () => [product], 1000)).resolves.toMatchObject({ kind: 'live' });
  await readStoredPriceCache();
  expect(warn).toHaveBeenCalled();
});

test('a read error falls back to network or demo data', async () => {
  await writeStoredPriceCache(JSON.stringify({ loadedAt: '2026-12-01T08:00:00.000Z', products: [product] }));
  mockFileSystem.fail('read');

  await expect(fetchPrices(undefined, failingLoad, 1000)).resolves.toEqual({ kind: 'offline' });
  await expect(fetchPrices(undefined, async () => [product], 1000)).resolves.toMatchObject({ kind: 'live' });
});

test('concurrent writes end with the last one, never a mix', async () => {
  await Promise.all([writeStoredPriceCache('eins'), writeStoredPriceCache('zwei'), writeStoredPriceCache('drei')]);
  await expect(readStoredPriceCache()).resolves.toBe('drei');
});
