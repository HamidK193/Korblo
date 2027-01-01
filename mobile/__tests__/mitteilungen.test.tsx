import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

// „Mitteilungen“ ist die eine Seite für Eingang, Preisalarme und den Weg zu den Einstellungen.
const mockState = {
  alarms: [{ productId: 'p1', targetPrice: 1.49, storeIds: [], push: true }],
  removeAlarm: jest.fn(),
  saveAlarm: jest.fn(),
  priceData: { kind: 'live', reloading: false },
  notifications: { priceAlerts: false, cartChanges: true, weeklyOffers: true, weekday: 'Mo', quietHours: true },
  updateNotifications: jest.fn(),
};
const mockAlerts = { available: true, signedIn: false, alerts: [], status: 'idle', refresh: jest.fn(), remove: jest.fn(), markSeen: jest.fn() };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/price-alerts-state', () => ({
  usePriceAlerts: () => mockAlerts,
  useAlertsInbox: () => ({ inbox: [], unreadCount: 0, markRead: jest.fn(), dismiss: jest.fn() }),
}));
jest.mock('@/data/products', () => ({
  ...jest.requireActual('@/data/products'),
  getProduct: (id: string) => (id === 'p1' ? { id, name: 'Butter 250 g', brand: '' } : undefined),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn() };
  return {
    router,
    useRouter: () => router,
    Redirect: ({ href }: { href: string }) => {
      const React = require('react');
      return React.createElement(require('react-native').Text, null, `Weiter zu ${href}`);
    },
  };
});

import AlertsRedirect from '@/app/alarme';
import NotificationsScreen from '@/app/benachrichtigungen';
import NotificationSettingsScreen from '@/app/einstellungen/mitteilungen';
import { UndoToast } from '@/components/undo-toast';

afterEach(() => jest.restoreAllMocks());

test('without an account the local price alarms are listed, without a sign-in wall', async () => {
  await render(<NotificationsScreen />);
  expect(screen.getByText('DEINE PREISALARME')).toBeOnTheScreen();
  expect(screen.getByText('Butter 250 g')).toBeOnTheScreen();
  expect(screen.getByText(/Wunschpreis 1,49/)).toBeOnTheScreen();
  expect(screen.getByText('Ohne Konto gelten Preisalarme nur auf diesem Gerät.')).toBeOnTheScreen();
  expect(screen.queryByText(/Anmelden|melde dich an/)).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByText('Butter 250 g'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/produkt/[id]', params: { id: 'p1' } });
  await fireEvent.press(screen.getByText('Mitteilungen einstellen'));
  expect(router.push).toHaveBeenCalledWith('/einstellungen/mitteilungen');
});

// Regel 13.12.2026 für alle Plattformen: ohne Rückfrage löschen, danach 5 Sekunden „Rückgängig“.
test('deleting a local alarm needs no confirmation and offers „Rückgängig“ for 5 s', async () => {
  jest.useFakeTimers();
  const alert = jest.spyOn(Alert, 'alert');
  try {
    await render(<><NotificationsScreen /><UndoToast /></>);
    await fireEvent.press(screen.getByRole('button', { name: 'Preisalarm für Butter 250 g löschen' }));
    expect(alert).not.toHaveBeenCalled();
    expect(mockState.removeAlarm).toHaveBeenCalledWith('p1');
    expect(screen.getByText('Preisalarm gelöscht')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Rückgängig: Preisalarm gelöscht' }));
    expect(mockState.saveAlarm).toHaveBeenCalledWith(mockState.alarms[0]);
    expect(screen.queryByText('Preisalarm gelöscht')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Preisalarm für Butter 250 g löschen' }));
    await act(async () => jest.advanceTimersByTime(5000));
    expect(screen.queryByText('Preisalarm gelöscht')).toBeNull();
    expect(mockState.saveAlarm).toHaveBeenCalledTimes(1);
  } finally {
    alert.mockRestore();
    jest.useRealTimers();
  }
});

test('without alarms a short hint explains how to set one', async () => {
  const alarms = mockState.alarms;
  mockState.alarms = [];
  await render(<NotificationsScreen />);
  expect(screen.getByText('Noch keine Preisalarme. Tippe auf einer Produktseite auf „Preisalarm“.')).toBeOnTheScreen();
  mockState.alarms = alarms;
});

test('/alarme forwards to /benachrichtigungen (taps on push messages keep working)', async () => {
  await render(<AlertsRedirect />);
  expect(screen.getByText('Weiter zu /benachrichtigungen')).toBeOnTheScreen();
});

test('the settings page has exactly three switches', async () => {
  await render(<NotificationSettingsScreen />);
  await act(async () => undefined);
  expect(screen.getAllByRole('switch').map((item) => item.props.accessibilityLabel)).toEqual(['Preisalarme', 'Neue Wochenangebote', 'Nachtruhe']);
  expect(screen.getByText('Korblo prüft Preisalarme beim Öffnen der App, nicht im Hintergrund.')).toBeOnTheScreen();
  expect(screen.queryByText(/Preisänderungen|Wochentag/)).not.toBeOnTheScreen();
});
