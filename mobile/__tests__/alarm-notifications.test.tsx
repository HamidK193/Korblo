import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import type { Product } from '@/data/products';
import type { NotificationSettings, PriceAlarm } from '@/state/app-state';

const mockState = {
  notifications: { priceAlerts: false, cartChanges: true, weeklyOffers: false, weekday: 'Mo', quietHours: true } as NotificationSettings,
  updateNotifications: jest.fn(),
  // Preisalarm-Blatt (Demo-Artikel butter_250).
  alarms: [] as PriceAlarm[],
  saveAlarm: jest.fn(),
  removeAlarm: jest.fn(),
  activeStoreIds: ['lidl', 'aldi'],
  stores: [{ id: 'lidl', name: 'Lidl', address: 'TEST 1', distanceKm: 1, latitude: 0, longitude: 0, branchCount: 1 }],
  getStore: () => ({ name: 'Lidl' }),
  nearby: null,
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: 'butter_250' }) }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@/lib/price-history', () => ({ usePriceHistory: () => ({ status: 'idle' }) }));
jest.mock('@/components/sheet', () => ({
  SheetScroll: ({ children }: { children: React.ReactNode }) => require('react').createElement(require('react-native').View, null, children),
}));

import NotificationsScreen from '@/app/einstellungen/mitteilungen';
import PriceAlarmSheet from '@/app/preisalarm/[id]';
import {
  ALARM_CHANNEL_ID,
  alarmNotificationText,
  notifyPriceAlarms,
  notifyServerAlertHits,
  onNotificationsAllowed,
  requestNotificationPermission,
  useAlarmNotificationTaps,
} from '@/lib/alarm-notifications';

const mockRouter = jest.requireMock<{ router: { push: jest.Mock; back: jest.Mock } }>('expo-router').router;
const notifications = jest.requireMock<typeof import('./mocks/expo-notifications')>('expo-notifications');
const { mockNotifications, scheduleNotificationAsync, requestPermissionsAsync, setNotificationChannelAsync } = notifications;

const product: Product = {
  id: 'alarm-test-milk', name: 'TEST Milch', brand: 'TEST', categoryId: 'molkerei-eier', packageSize: '1 l',
  unitAmount: 1, unit: 'l', imageUrl: '', history: [],
  prices: [
    { storeId: 'lidl', price: 0.99, source: 'Open Prices', observedAt: '2026-12-03', demo: false },
    { storeId: 'rewe', price: 1.29, source: 'Open Prices', observedAt: '2026-12-04', demo: false },
  ],
};
const alarm: PriceAlarm = { productId: product.id, targetPrice: 1, storeIds: ['lidl', 'rewe'], push: true };
const settings: NotificationSettings = { priceAlerts: true, cartChanges: true, weeklyOffers: true, weekday: 'Mo', quietHours: true };
const noon = new Date(2026, 11, 9, 12, 0);

const check = (changes: Partial<Parameters<typeof notifyPriceAlarms>[0]> = {}) =>
  notifyPriceAlarms({ products: [product], alarms: [alarm], activeStoreIds: ['lidl', 'rewe'], notifications: settings, now: noon, ...changes });

beforeEach(async () => {
  mockNotifications.reset();
  mockRouter.push.mockClear();
  mockRouter.back.mockClear();
  mockState.saveAlarm.mockClear();
  mockState.alarms = [];
  mockState.notifications = { ...mockState.notifications, priceAlerts: false };
  await AsyncStorage.clear();
  jest.replaceProperty(Platform, 'OS', 'android');
});

afterEach(() => jest.restoreAllMocks());

describe('notifyPriceAlarms', () => {
  test('one local notification per hit on the "Preisalarme" channel, never twice for the same observation', async () => {
    mockNotifications.setPermission('granted');

    await expect(check()).resolves.toBe(1);
    await expect(check()).resolves.toBe(0);
    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: `preisalarm:${product.id}`,
      content: { title: 'Zielpreis beobachtet', body: expect.stringMatching(/^TEST Milch: 0,99\s€ bei Lidl am 03\.12\.26$/), data: { productId: product.id } },
      trigger: { channelId: ALARM_CHANNEL_ID },
    });
    expect(setNotificationChannelAsync).toHaveBeenCalledWith('preisalarme', expect.objectContaining({ name: 'Preisalarme' }));

    // Eine neue Beobachtung ist ein neuer Treffer.
    const cheaper = { ...product, prices: [...product.prices, { storeId: 'rewe' as const, price: 0.89, source: 'Open Prices' as const, observedAt: '2026-12-08', demo: false }] };
    await expect(check({ products: [cheaper] })).resolves.toBe(1);
    expect(scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({
      content: expect.objectContaining({ body: expect.stringMatching(/0,89\s€ bei Rewe am 08\.12\.26$/) }),
    }));
  });

  test('two checks at the same time still notify once', async () => {
    mockNotifications.setPermission('granted');
    await Promise.all([check(), check(), check()]);
    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  test('respects the setting, the switch of the alarm, quiet hours and demo prices', async () => {
    mockNotifications.setPermission('granted');
    await expect(check({ notifications: { ...settings, priceAlerts: false } })).resolves.toBe(0);
    await expect(check({ alarms: [{ ...alarm, push: false }] })).resolves.toBe(0);
    await expect(check({ products: [{ ...product, prices: product.prices.map((price) => ({ ...price, demo: true })) }] })).resolves.toBe(0);
    await expect(check({ alarms: [{ ...alarm, targetPrice: 0.5 }] })).resolves.toBe(0);

    // Nachtruhe: still, der Treffer meldet sich danach.
    await expect(check({ now: new Date(2026, 11, 9, 23, 0) })).resolves.toBe(0);
    await expect(check({ now: new Date(2026, 11, 10, 7, 30) })).resolves.toBe(1);
  });

  test('without permission nothing is shown or requested; once allowed, the open hit is shown', async () => {
    await expect(check()).resolves.toBe(0);
    mockNotifications.setPermission('denied', { canAskAgain: false });
    await expect(check()).resolves.toBe(0);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();

    mockNotifications.setPermission('granted');
    await expect(check()).resolves.toBe(1);
  });

  test('a deleted alarm forgets its hit, so a new alarm notifies again', async () => {
    mockNotifications.setPermission('granted');
    await check();
    await check({ alarms: [] });
    await expect(check()).resolves.toBe(1);
  });

  test('a failed notification is retried at the next check', async () => {
    mockNotifications.setPermission('granted');
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    scheduleNotificationAsync.mockRejectedValueOnce(new Error('kaputt'));
    await expect(check()).resolves.toBe(0);
    await expect(check()).resolves.toBe(1);
  });

  test('the text names product, price, market and the date like at the price', () => {
    const { title, body } = alarmNotificationText(product, product.prices[0]);
    expect(title).toBe('Zielpreis beobachtet');
    expect(body).toMatch(/^TEST Milch: 0,99\s€ bei Lidl am 03\.12\.26$/);
    expect(body).not.toMatch(/Beobachtet am|Open Prices/);
  });
});

describe('permission', () => {
  test('asks only on request, after creating the channel; blocked means settings', async () => {
    const allowed = jest.fn();
    const unsubscribe = onNotificationsAllowed(allowed);
    await expect(requestNotificationPermission()).resolves.toBe('granted');
    // Gleich danach prüft die App die offenen Treffer noch einmal.
    expect(allowed).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(requestPermissionsAsync.mock.invocationCallOrder[0]);

    mockNotifications.reset();
    mockNotifications.setPermission('denied', { canAskAgain: false });
    await expect(requestNotificationPermission()).resolves.toBe('denied');
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    mockNotifications.setPermission('undetermined', { afterRequest: 'denied' });
    await expect(requestNotificationPermission()).resolves.toBe('denied');
  });

  test('settings: enabling notifications without an alarm does not request permission', async () => {
    await render(<NotificationsScreen />);
    await fireEvent.press(screen.getByLabelText('Preisalarme'));
    expect(mockState.updateNotifications).toHaveBeenCalledWith({ priceAlerts: true });
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
  });

  test('settings: switching price alarms on can request permission for an existing alarm', async () => {
    mockState.alarms = [alarm];
    await render(<NotificationsScreen />);
    await act(async () => undefined);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Preisalarme'));
    await act(async () => undefined);
    expect(mockState.updateNotifications).toHaveBeenCalledWith({ priceAlerts: true });
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('settings: when notifications are blocked, price alarms stay in the app and "Einstellungen öffnen" leads there', async () => {
    mockState.alarms = [alarm];
    mockState.notifications = { ...mockState.notifications, priceAlerts: true };
    mockNotifications.setPermission('denied', { canAskAgain: false });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await render(<NotificationsScreen />);
    await act(async () => undefined);

    expect(screen.getByText(/Erreichte Wunschpreise siehst du weiter in der App unter Mitteilungen/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Einstellungen öffnen'));
    expect(openSettings).toHaveBeenCalled();
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('tapping a notification', () => {
  const openProduct = (id: string) => mockRouter.push({ pathname: '/produkt/[id]', params: { id } });
  function Taps({ ready }: { ready: boolean }) {
    useAlarmNotificationTaps(ready, openProduct);
    return null;
  }
  const response = { notification: { request: { content: { data: { productId: product.id } } } } };

  test('opens the product, also when the app started from the notification', async () => {
    notifications.getLastNotificationResponse.mockReturnValueOnce(response);
    await render(<Taps ready={false} />);
    expect(mockRouter.push).not.toHaveBeenCalled();

    await render(<Taps ready />);
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/produkt/[id]', params: { id: product.id } });
    expect(notifications.clearLastNotificationResponse).toHaveBeenCalled();

    const listener = (notifications.addNotificationResponseReceivedListener.mock.calls.at(-1) as unknown as [(value: unknown) => void])[0];
    listener({ notification: { request: { content: { data: { productId: 'other' } } } } });
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/produkt/[id]', params: { id: 'other' } });
  });

  test('a push from the server with screen "alarme" opens the price alerts', async () => {
    const openAlerts = jest.fn();
    function ServerTaps() {
      useAlarmNotificationTaps(true, openProduct, openAlerts);
      return null;
    }
    notifications.getLastNotificationResponse.mockReturnValueOnce({ notification: { request: { content: { data: { screen: 'alarme', alert_id: 'a1' } } } } });
    await render(<ServerTaps />);
    expect(openAlerts).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(notifications.clearLastNotificationResponse).toHaveBeenCalled();
  });
});

describe('account price alerts as local notifications', () => {
  const hit = { id: 'a1', itemName: 'Butter 250 g', matchPrice: 1.59, matchRetailer: 'Lidl', matchObservedAt: '2026-12-08T08:00:00Z', unread: true, paused: false };

  test('a new unread hit notifies once and opens the price alerts', async () => {
    mockNotifications.setPermission('granted');
    await expect(notifyServerAlertHits([hit], settings, noon)).resolves.toBe(1);
    await expect(notifyServerAlertHits([hit], settings, noon)).resolves.toBe(0);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'konto-preisalarm:a1',
      content: {
        title: 'Preisalarm: Butter 250 g',
        body: expect.stringMatching(/^Jetzt ab 1,59\s€ bei Lidl am 08\.12\.26\. Preise sind Beobachtungen, keine Garantie\.$/),
        data: { screen: 'alarme', alert_id: 'a1' },
      },
      trigger: { channelId: ALARM_CHANNEL_ID },
    });
    // Ein günstigerer Treffer meldet sich neu.
    await expect(notifyServerAlertHits([{ ...hit, matchPrice: 1.49 }], settings, noon)).resolves.toBe(1);
  });

  test('read, paused, switched off, quiet hours or no permission: nothing', async () => {
    await expect(notifyServerAlertHits([hit], settings, noon)).resolves.toBe(0);
    mockNotifications.setPermission('granted');
    await expect(notifyServerAlertHits([{ ...hit, unread: false }, { ...hit, id: 'a2', paused: true }], settings, noon)).resolves.toBe(0);
    await expect(notifyServerAlertHits([hit], { ...settings, priceAlerts: false }, noon)).resolves.toBe(0);
    await expect(notifyServerAlertHits([hit], settings, new Date(2026, 11, 9, 23, 0))).resolves.toBe(0);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('local checks do not forget the account hits', async () => {
    mockNotifications.setPermission('granted');
    await notifyServerAlertHits([hit], settings, noon);
    await check({ alarms: [] });
    await expect(notifyServerAlertHits([hit], settings, noon)).resolves.toBe(0);
  });
});

describe('price alarm sheet', () => {
  beforeEach(() => {
    mockState.notifications = { ...mockState.notifications, priceAlerts: true };
  });

  test('saving with Mitteilung asks for permission once and closes when allowed', async () => {
    await render(<PriceAlarmSheet />);
    await act(async () => undefined);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Alarm speichern'));
    await act(async () => undefined);
    expect(mockState.saveAlarm).toHaveBeenCalledWith(expect.objectContaining({ productId: 'butter_250', push: true }));
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('denied: the alarm is saved, stays in the app and the sheet shows the way to the settings', async () => {
    mockNotifications.setPermission('undetermined', { afterRequest: 'denied' });
    await render(<PriceAlarmSheet />);
    await act(async () => undefined);

    await fireEvent.press(screen.getByText('Alarm speichern'));
    await act(async () => undefined);
    expect(mockState.saveAlarm).toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(screen.getByText('Preisalarm gespeichert')).toBeTruthy();
    expect(screen.getByText('Einstellungen öffnen')).toBeTruthy();

    await fireEvent.press(screen.getByText('Fertig'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('without Mitteilung nothing is asked', async () => {
    await render(<PriceAlarmSheet />);
    await fireEvent(screen.getByLabelText('Mitteilung'), 'valueChange', false);
    await fireEvent.press(screen.getByText('Alarm speichern'));
    await act(async () => undefined);
    expect(mockState.saveAlarm).toHaveBeenCalledWith(expect.objectContaining({ push: false }));
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
