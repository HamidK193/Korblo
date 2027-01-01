import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

// Durchgang 13.12.2026: Die Vergleichstabelle auf „Korblo Plus“ hatte dünne und fette Haken und einen Strich, der
// wie eine leere Zelle wirkte. Jetzt gleiche Symbole in beiden Spalten; jede Zeile liest sich als ein Satz.

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/state/family-state', () => ({ useFamily: () => ({ session: null }) }));
const mockTrialPlan = { option: { id: 'monat:test14', storeProductId: 'plus:monat' }, period: 'month', price: '2,49 €', hasTrial: true };
const mockBasePlan = { option: { id: 'jahr', storeProductId: 'plus:jahr' }, period: 'year', price: '17,89 €', hasTrial: false };
const mockPurchasePlus = jest.fn(async (_userId: string, _plan: unknown) => 'production');
let mockStoreEnabled = false;
jest.mock('@/lib/plus-purchases', () => ({
  get PURCHASES_AVAILABLE() { return mockStoreEnabled; },
  get PLAY_SALES_CONFIGURED() { return mockStoreEnabled; },
  purchaseGateOpen: async () => true,
  readPlusStore: async () => ({ plans: [mockTrialPlan, mockBasePlan], existing: 'none' }),
  purchasePlus: (userId: string, plan: unknown) => mockPurchasePlus(userId, plan),
  confirmPlusWithServer: async () => ({ active: true, source: 'abo' }),
}));

import PlusScreen from '@/app/plus';
import { PlusPurchase } from '@/components/plus-purchase';

test('the comparison shows no text ticks or dashes and reads each row as one sentence', async () => {
  await render(<PlusScreen />);
  expect(screen.queryByText('✓')).toBeNull();
  expect(screen.queryByText('–')).toBeNull();
  expect(screen.getByLabelText('Preisvergleich & Korb: kostenlos enthalten, Plus enthalten')).toBeOnTheScreen();
  expect(screen.getByLabelText('Personen pro Gruppe: kostenlos 2, Plus bis 6')).toBeOnTheScreen();
  expect(screen.getByLabelText('Preisalarme: kostenlos 3, Plus unbegrenzt')).toBeOnTheScreen();
});

test('the regular build shows supported Plus benefits without purchase or preview content', async () => {
  await render(<PlusScreen />);

  expect(screen.getByText('Mehr gemeinsame Körbe')).toBeOnTheScreen();
  expect(screen.getByText('Unbegrenzte Preisalarme')).toBeOnTheScreen();
  expect(screen.queryByText(/bald verfügbar|12 Monate|Wer kauft gerade was|Ersparnis-Statistik|Play-Kaufprüfung/i)).toBeNull();
  expect(screen.queryByRole('button', { name: /abonnieren|für Korblo Plus anmelden/i })).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
});

test('checkout displays the actual renewal price and selects the corresponding trial', async () => {
  mockStoreEnabled = true;
  const account = '6b9bcf34-efd0-4bac-9470-fc00384ce34e';
  await render(<PlusPurchase userId={account} />);
  const trial = await screen.findByRole('radio', { name: '2,49 € pro Monat' });
  expect(screen.getByText('14 Tage kostenlos. Danach werden automatisch 2,49 € pro Monat berechnet.')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: '17,89 € pro Jahr' })).toBeOnTheScreen();
  const subscribed = screen.getByRole('button', { name: 'Mit Google Play abonnieren' });
  expect(subscribed).toBeDisabled();
  await fireEvent.press(trial);
  await fireEvent.press(subscribed);
  await waitFor(() => expect(mockPurchasePlus).toHaveBeenCalledWith(account, mockTrialPlan));

  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  try {
    await fireEvent.press(screen.getByRole('button', { name: 'In Google Play verwalten' }));
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/account/subscriptions?sku=plus&package=de.korblo.app');
  } finally {
    open.mockRestore();
  }
});

afterEach(() => { mockStoreEnabled = false; });
