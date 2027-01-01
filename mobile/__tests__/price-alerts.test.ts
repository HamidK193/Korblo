import { Platform } from 'react-native';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

import {
  isGroupFull,
  isReadOnlyList,
  memberLimitText,
  parseHouseholdLimits,
  removalsOnly,
  type HouseholdLimit,
} from '@/lib/family';
import {
  alertErrorKind,
  alertErrorText,
  alertGoalText,
  isAlertItemId,
  parsePriceAlerts,
  parsePriceInput,
  priceInputText,
  referenceSuffix,
  seenTimestamp,
  serverInboxItems,
  todayBestEstimate,
  uploadLocalAlarms,
} from '@/lib/price-alerts';
import { canUsePush, registerPushToken, type PushEnvironment } from '@/lib/push';

const notifications = jest.requireMock<typeof import('./mocks/expo-notifications')>('expo-notifications');
const ARTICLE = '0b5c3f1e-2a4d-4c6b-9e8f-1a2b3c4d5e6f';
// Jest ersetzt das geschützte Leerzeichen von toLocaleString nicht: Euro-Texte normalisieren.
const plain = (text: string) => text.replace(/ /g, ' ');

describe('price alerts: parsing the server answer', () => {
  test('maps my_price_alerts rows, numbers may come as text', () => {
    const [alert] = parsePriceAlerts([{
      id: 'a1', item_id: 'butter_250', item_name: 'Butter 250 g', max_price: null, baseline_price: '1.79',
      created_at: '2026-12-09T10:00:00Z', best_price: 1.59, best_retailer: 'Lidl', best_observed_at: '2026-12-08T08:00:00Z',
      match_price: '1.59', match_retailer: 'Lidl', match_observed_at: '2026-12-08T08:00:00Z', matched_at: '2026-12-09T11:00:00Z',
      unread: true, paused: false,
    }]);
    expect(alert).toEqual(expect.objectContaining({
      id: 'a1', itemId: 'butter_250', maxPrice: undefined, baselinePrice: 1.79, bestPrice: 1.59, matchPrice: 1.59, unread: true, paused: false,
    }));
    expect(parsePriceAlerts(null)).toEqual([]);
    expect(parsePriceAlerts([{ id: 'x' }])).toEqual([]);
  });

  test('only catalog articles and Basics types can have alerts', () => {
    expect(isAlertItemId(ARTICLE)).toBe(true);
    expect(isAlertItemId('butter_250')).toBe(true);
    expect(isAlertItemId('gtin_4006040000000')).toBe(false);
    expect(isAlertItemId('alarm-test-milk')).toBe(false);
    expect(isAlertItemId(undefined)).toBe(false);
  });
});

describe('price alerts: Wunschpreis input', () => {
  test('reads German and dotted decimals', () => {
    expect(parsePriceInput('1,49')).toBe(1.49);
    expect(parsePriceInput(' 1.5 € ')).toBe(1.5);
    expect(parsePriceInput(',99')).toBe(0.99);
    expect(parsePriceInput('2')).toBe(2);
  });

  test('rejects empty, zero, too many decimals and out of range', () => {
    for (const text of ['', ',', '0', '0,00', '1,499', 'abc', '1.2.3', '10000', '-1']) {
      expect(parsePriceInput(text)).toBeUndefined();
    }
  });

  test('prefills with a comma', () => {
    expect(priceInputText(1.5)).toBe('1,50');
  });
});

describe('price alerts: texts', () => {
  test('goal text with Wunschpreis or below today, Basics per reference amount', () => {
    expect(plain(alertGoalText({ maxPrice: 1.49 }))).toBe('Wunschpreis 1,49 €');
    const suffix = referenceSuffix({ amount: 250, unit: 'g' });
    expect(suffix).toBe(' je 250 g');
    expect(plain(alertGoalText({ baselinePrice: 1.59 }, suffix))).toBe('günstiger als 1,59 € je 250 g');
    expect(referenceSuffix(undefined)).toBe('');
  });

  test('maps server errors to the texts from docs/PREISALARME.md', () => {
    expect(alertErrorKind({ message: 'plus_required', code: 'P0001' })).toBe('plus_required');
    expect(alertErrorText({ message: 'plus_required' })).toBe('Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.');
    expect(alertErrorText({ message: 'no_price' })).toBe('Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an.');
    expect(alertErrorKind({ code: '23505', message: 'duplicate key value violates unique constraint "price_alerts_user_id_item_id_key"' })).toBe('duplicate');
    expect(alertErrorText({ message: 'not authenticated' })).toBe('Bitte melde dich an, um Preisalarme zu nutzen.');
    expect(alertErrorKind(new TypeError('Network request failed'))).toBe('network');
    expect(alertErrorKind({ message: 'TypeError: Failed to fetch' })).toBe('network');
    expect(alertErrorText(new Error('irgendwas'))).toBe('Das hat nicht geklappt. Versuch es gleich noch einmal.');
  });
});

describe('price alerts: today and seen', () => {
  test('today: catalog by package price without demo prices, Basics by price per reference without app prices', () => {
    const prices = [
      { price: 0.79, observedAt: '2026-12-01', demo: true },
      { price: 1.19, observedAt: '2026-12-03', demo: false },
      { price: 0.99, observedAt: '2026-12-04', demo: false },
    ];
    expect(todayBestEstimate(ARTICLE, prices)).toEqual({ price: 0.99, observedAt: '2026-12-04' });
    const offers = [
      { comparablePrice: 1.29, observedAt: '2026-12-05', requiresApp: true },
      { comparablePrice: 1.59, observedAt: '2026-12-06', requiresApp: false },
    ];
    expect(todayBestEstimate('butter_250', prices, offers)).toEqual({ price: 1.59, observedAt: '2026-12-06' });
    expect(todayBestEstimate('butter_250', prices, [])).toBeUndefined();
  });

  test('seen_at is never before the latest hit, even with a slow phone clock', () => {
    const now = new Date('2026-12-09T10:00:00Z');
    expect(seenTimestamp([{ matchedAt: '2026-12-09T09:00:00Z' }], now)).toBe('2026-12-09T10:00:00.000Z');
    expect(seenTimestamp([{ matchedAt: '2026-12-09T10:05:00Z' }, { matchedAt: undefined }], now)).toBe('2026-12-09T10:05:01.000Z');
  });
});

describe('local and account alarms', () => {
  const alert = parsePriceAlerts([{
    id: 'a1', item_id: 'butter_250', item_name: 'Butter 250 g', max_price: 1.6, created_at: '2026-12-09T10:00:00Z',
    match_price: 1.59, match_retailer: 'Lidl', match_observed_at: '2026-12-08T08:00:00Z', matched_at: '2026-12-09T11:00:00Z', unread: true, paused: false,
  }])[0];

  test('account hits become inbox entries; paused or without hit not', () => {
    const [item] = serverInboxItems([alert, { ...alert, id: 'a2', paused: true }, { ...alert, id: 'a3', matchPrice: undefined }]);
    expect(serverInboxItems([alert, { ...alert, id: 'a2', paused: true }, { ...alert, id: 'a3', matchPrice: undefined }])).toHaveLength(1);
    expect(item).toEqual(expect.objectContaining({ kind: 'alarm', productId: 'butter_250', date: '2026-12-08', read: false, alertId: 'a1' }));
    expect(plain(item.text)).toBe('1,59 € bei Lidl beobachtet (Wunschpreis 1,60 €).');
    expect(serverInboxItems([{ ...alert, unread: false }])[0].read).toBe(true);
  });

  test('uploads local alarms once: target price as Wunschpreis, skips demo items, stops at the free limit', async () => {
    const create = jest.fn(async (itemId: string) => {
      if (itemId === 'pasta_500') throw { message: 'plus_required' };
      if (itemId === 'milk_15') throw { code: '23505', message: 'duplicate key' };
    });
    const local = [
      { productId: 'butter_250', targetPrice: 1.5 },
      { productId: 'alarm-test-milk', targetPrice: 0.9 },
      { productId: ARTICLE, targetPrice: 2.199 },
      { productId: 'coffee_500', targetPrice: 4 },
      { productId: 'milk_15', targetPrice: 0.99 },
      { productId: 'pasta_500', targetPrice: 0.8 },
      { productId: 'bananas_1kg', targetPrice: 1 },
    ];
    const done = await uploadLocalAlarms(local, [{ itemId: 'coffee_500' }], (id) => `Name ${id}`, create);
    expect(done).toEqual(['butter_250', ARTICLE, 'coffee_500', 'milk_15']);
    expect(create).toHaveBeenCalledWith('butter_250', 'Name butter_250', 1.5);
    expect(create).toHaveBeenCalledWith(ARTICLE, `Name ${ARTICLE}`, 2.2);
    expect(create).not.toHaveBeenCalledWith('alarm-test-milk', expect.anything(), expect.anything());
    expect(create).not.toHaveBeenCalledWith('bananas_1kg', expect.anything(), expect.anything());
  });
});

describe('group limits', () => {
  const free: HouseholdLimit = { householdId: 'h1', plus: false, members: 2, memberLimit: 2, lists: 2, listLimit: 1, liveListId: 'l1' };

  test('parses my_household_limits and shows people', () => {
    const limits = parseHouseholdLimits([
      { household_id: 'h1', plus: false, members: '2', member_limit: 2, lists: 2, list_limit: 1, live_list_id: 'l1' },
      { household_id: 'h2', plus: true, members: 3, member_limit: 6, lists: 4, list_limit: null, live_list_id: null },
    ]);
    expect(limits.h1).toEqual(free);
    expect(memberLimitText(limits.h1)).toBe('2 von 2 Personen · bis 6 mit Plus');
    expect(memberLimitText(limits.h2)).toBe('3 von 6 Personen');
    expect(isGroupFull(limits.h1, 2)).toBe(true);
    expect(isGroupFull(limits.h2, 3)).toBe(false);
    expect(isGroupFull(undefined, 5)).toBe(false);
    expect(parseHouseholdLimits(null)).toEqual({});
  });

  test('without Plus only the live list is editable; unknown limits keep everything editable', () => {
    expect(isReadOnlyList(free, 'l1')).toBe(false);
    expect(isReadOnlyList(free, 'l2')).toBe(true);
    expect(isReadOnlyList({ ...free, plus: true, liveListId: null }, 'l2')).toBe(false);
    expect(isReadOnlyList(undefined, 'l2')).toBe(false);
  });

  test('a read-only list only sends removals', () => {
    const base = { lines: [{ productId: 'a', quantity: 1 }, { productId: 'b', quantity: 2 }], checked: ['b'] };
    const local = { lines: [{ productId: 'a', quantity: 5 }, { productId: 'c', quantity: 1 }] };
    expect(removalsOnly(base, local)).toEqual({ lines: [{ productId: 'a', quantity: 1 }], checked: [] });
  });
});

describe('push preparation', () => {
  const env: PushEnvironment = { platform: 'android', expoGo: false, projectId: 'eas-project', server: true, hasTokenApi: true };

  beforeEach(() => {
    notifications.mockNotifications.reset();
    mockRpc.mockReset().mockResolvedValue({ error: null });
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  afterEach(() => jest.restoreAllMocks());

  test('is a no-op in Expo Go, on the web, without EAS projectId or token API', async () => {
    expect(canUsePush(env)).toBe(true);
    for (const changed of [{ expoGo: true }, { platform: 'web' }, { projectId: undefined }, { hasTokenApi: false }, { server: false }]) {
      await expect(registerPushToken({ ask: true }, { ...env, ...changed })).resolves.toBe('unavailable');
    }
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('first alert asks for permission and registers the Expo token', async () => {
    await expect(registerPushToken({ ask: true }, env)).resolves.toBe('registered');
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'eas-project' });
    expect(mockRpc).toHaveBeenCalledWith('register_push_token', { p_token: 'ExponentPushToken[test-token-123]', p_platform: 'expo' });
  });

  test('later alerts never ask; denied means nothing is registered', async () => {
    await expect(registerPushToken({ ask: false }, env)).resolves.toBe('denied');
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();

    notifications.mockNotifications.setPermission('undetermined', { afterRequest: 'denied' });
    await expect(registerPushToken({ ask: true }, env)).resolves.toBe('denied');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('a failing token request is reported, not thrown', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    notifications.mockNotifications.setPermission('granted');
    notifications.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('no FCM'));
    await expect(registerPushToken({ ask: false }, env)).resolves.toBe('failed');
  });
});
