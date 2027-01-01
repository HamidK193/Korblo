import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockAlerts = {
  available: true,
  signedIn: true,
  alerts: [] as unknown[],
  status: 'ready',
  unreadCount: 0,
  alertFor: jest.fn((): unknown => undefined),
  refresh: jest.fn(),
  create: jest.fn(async () => undefined),
  update: jest.fn(async () => undefined),
  remove: jest.fn(async () => undefined),
  markSeen: jest.fn(async () => undefined),
};
jest.mock('@/state/price-alerts-state', () => ({ usePriceAlerts: () => mockAlerts }));
jest.mock('@/state/plus-state', () => ({ usePlus: () => ({ active: false, source: null, until: null }) }));
jest.mock('@/state/app-state', () => ({ useAppState: () => ({ priceData: {}, alarms: [] }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/basket-prices', () => ({
  useBasicOffers: () => Object.assign(() => [{
    basicName: 'Butter · 250 g', comparablePrice: 1.59, observedAt: '2026-12-08', requiresApp: false, referenceAmount: 250, referenceUnit: 'g',
  }], { loading: false }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ id: 'butter_250' }) }));
jest.mock('@/components/sheet', () => ({
  SheetScroll: ({ children }: { children: React.ReactNode }) => require('react').createElement(require('react-native').View, null, children),
}));

import PriceAlarmSheet from '@/app/preisalarm/[id]';
import { LANGUAGE_STORAGE_KEY, LanguageProvider } from '@/i18n/language';

const mockRouter = jest.requireMock<{ router: { push: jest.Mock; back: jest.Mock } }>('expo-router').router;

beforeEach(() => {
  jest.clearAllMocks();
  mockAlerts.alerts = [];
});

test('signed in: default is "cheaper than today" per reference amount; saving creates the account alert', async () => {
  await render(<PriceAlarmSheet />);
  expect(screen.getByText(/Melden, wenn es günstiger wird als heute \(ab 1,59\s€ je 250 g\)/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Alarm speichern'));
  await act(async () => undefined);
  expect(mockAlerts.create).toHaveBeenCalledWith('butter_250', expect.any(String), undefined);
  expect(mockRouter.back).toHaveBeenCalled();
});

test('Wunschpreis with a German comma', async () => {
  await render(<PriceAlarmSheet />);
  await fireEvent.press(screen.getByText('Wunschpreis angeben'));
  await fireEvent.changeText(screen.getByLabelText('Wunschpreis in Euro je 250 g'), '1,49');
  await fireEvent.press(screen.getByText('Alarm speichern'));
  await act(async () => undefined);
  expect(mockAlerts.create).toHaveBeenCalledWith('butter_250', expect.any(String), 1.49);
});

test('plus_required shows the text and the way to Plus', async () => {
  mockAlerts.create.mockRejectedValueOnce({ message: 'plus_required' });
  await render(<PriceAlarmSheet />);
  await fireEvent.press(screen.getByText('Alarm speichern'));
  await act(async () => undefined);
  expect(screen.getByText('Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Korblo Plus ansehen'));
  expect(mockRouter.push).toHaveBeenCalledWith('/plus');
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('Turkish price alerts keep the original item and decimal input and explain the Plus limit', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'tr');
  mockAlerts.create.mockRejectedValueOnce({ message: 'plus_required' });
  await render(<LanguageProvider enabled><PriceAlarmSheet /></LanguageProvider>);
  expect(await screen.findByText('Fiyat alarmı kur')).toBeOnTheScreen();
  expect(screen.getByText('Kerrygold Irische Butter 250 g')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Hedef fiyat belirle'));
  await fireEvent.changeText(screen.getByLabelText(/^Avro cinsinden hedef fiyat/), '1,49');
  await fireEvent.press(screen.getByText('Alarmı kaydet'));
  expect(await screen.findByText('3 fiyat alarmı ücretsiz. Korblo Plus ile sınırsız.')).toBeOnTheScreen();
  expect(mockAlerts.create).toHaveBeenCalledWith('butter_250', 'Kerrygold Irische Butter 250 g', 1.49);
  expect(screen.getByDisplayValue('1,49')).toBeOnTheScreen();
});
