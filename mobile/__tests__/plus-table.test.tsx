import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

// Durchgang 13.12.2026: Die Vergleichstabelle auf „Korblo Plus“ hatte dünne und fette Haken und einen Strich, der
// wie eine leere Zelle wirkte. Jetzt gleiche Symbole in beiden Spalten; jede Zeile liest sich als ein Satz.

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
  return { router, useRouter: () => router, useLocalSearchParams: () => ({}) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/state/family-state', () => ({ useFamily: () => ({ session: null }) }));
const mockTrialPlan = {
  option: { id: 'monat:test14', storeProductId: 'plus:monat', pricingPhases: [{ price: { amountMicros: 2_490_000, currencyCode: 'EUR' } }] },
  period: 'month', price: '2,49 €', hasTrial: true,
};
const mockBasePlan = {
  option: { id: 'jahr', storeProductId: 'plus:jahr', pricingPhases: [{ price: { amountMicros: 17_890_000, currencyCode: 'EUR' } }] },
  period: 'year', price: '17,89 €', hasTrial: false,
};
const mockPurchasePlus = jest.fn(async (_userId: string, _plan: unknown) => 'production');
const mockReadStore = jest.fn(async (_userId: string, _includeOffers: boolean) => ({ plans: [mockTrialPlan, mockBasePlan], existing: 'none' }));
const mockPurchaseGate = jest.fn(async () => true);
const mockRestorePlus = jest.fn(async (_userId: string) => 'none');
const mockConfirmPlus = jest.fn(async (_userId: string): Promise<{ active: boolean; source: string | null }> => ({ active: true, source: 'abo' }));
let mockStoreEnabled = false;
let mockPlus = { active: false, source: null as string | null, until: null as string | null, refresh: async () => {} };
jest.mock('@/state/plus-state', () => ({ usePlus: () => mockPlus }));
jest.mock('@/lib/plus-purchases', () => ({
  get PURCHASES_AVAILABLE() { return mockStoreEnabled; },
  get PLAY_SALES_CONFIGURED() { return mockStoreEnabled; },
  purchaseGateOpen: () => mockPurchaseGate(),
  readPlusStore: (userId: string, includeOffers: boolean) => mockReadStore(userId, includeOffers),
  purchasePlus: (userId: string, plan: unknown) => mockPurchasePlus(userId, plan),
  restorePlus: (userId: string) => mockRestorePlus(userId),
  confirmPlusWithServer: (userId: string) => mockConfirmPlus(userId),
}));

import PlusScreen from '@/app/plus';
import { PlusPurchase } from '@/components/plus-purchase';
import { annualPriceDetails, planKey, selectedPlusPlan } from '@/lib/plus-paywall';

test('the comparison shows no text ticks or dashes and reads each row as one sentence', async () => {
  await render(<PlusScreen />);
  expect(screen.queryByLabelText('Preisvergleich & Korb: kostenlos enthalten, Plus enthalten')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Alle Vorteile vergleichen' }));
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
  expect(screen.queryByText('Vielleicht später')).toBeNull();
  expect(screen.getByText('Plus-Abos sind gerade nicht verfügbar.')).toBeOnTheScreen();
});

test('checkout displays the actual renewal price and selects the corresponding trial', async () => {
  mockStoreEnabled = true;
  const account = '6b9bcf34-efd0-4bac-9470-fc00384ce34e';
  await render(<PlusPurchase userId={account} />);
  const trial = await screen.findByRole('radio', { name: /^Monatlich, 2,49 € pro Monat/ });
  const year = screen.getByRole('radio', { name: /^Jährlich, 17,89 € pro Jahr/ });
  expect(year).toBeChecked();
  expect(screen.getByText('14 Tage kostenlos')).toBeOnTheScreen();
  expect(screen.queryByText('14 Tage kostenlos. Danach werden automatisch 2,49 € pro Monat berechnet.')).toBeNull();
  expect(screen.getByRole('button', { name: 'Plus abonnieren' })).toBeEnabled();
  await fireEvent.press(trial);
  expect(screen.getByText('14 Tage kostenlos. Danach werden automatisch 2,49 € pro Monat berechnet.')).toBeOnTheScreen();
  expect(mockPurchasePlus).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '14 Tage kostenlos testen' }));
  await waitFor(() => expect(mockPurchasePlus).toHaveBeenCalledWith(account, mockTrialPlan));

  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  try {
    await fireEvent.press(screen.getByRole('link', { name: 'In Google Play verwalten' }));
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/account/subscriptions?sku=plus&package=de.korblo.app');
  } finally {
    open.mockRestore();
  }
});

test('a successful catalog retry clears the previous error and keeps the selected annual plan', async () => {
  mockStoreEnabled = true;
  mockReadStore.mockRejectedValueOnce(new Error('offline'));
  await render(<PlusPurchase userId="test-account" />);
  expect(await screen.findByText('Der Vorgang ist gerade nicht möglich. Versuch es noch einmal.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tarife erneut laden' }));
  expect(await screen.findByRole('button', { name: 'Plus abonnieren' })).toBeEnabled();
  expect(screen.queryByText('Der Vorgang ist gerade nicht möglich. Versuch es noch einmal.')).toBeNull();
});

test('with identical trial terms the plan rows need no individual trial label', async () => {
  mockStoreEnabled = true;
  mockReadStore.mockResolvedValueOnce({ plans: [mockTrialPlan, { ...mockBasePlan, hasTrial: true }], existing: 'none' });
  await render(<PlusPurchase userId="test-account" />);
  expect(await screen.findByRole('button', { name: '14 Tage kostenlos testen' })).toBeEnabled();
  expect(screen.queryByText('14 Tage kostenlos')).toBeNull();
});

test('paused sales keep restore reachable without prices or a subscription action', async () => {
  mockStoreEnabled = true;
  mockPurchaseGate.mockResolvedValueOnce(false);
  await render(<PlusPurchase userId="test-account" />);
  expect(await screen.findByText('Plus-Abos sind gerade nicht verfügbar.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Käufe wiederherstellen' })).toBeEnabled();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Plus abonnieren' })).toBeNull();
});

test('a restore without a purchase can finish after a failed server check', async () => {
  mockStoreEnabled = true;
  mockConfirmPlus.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ active: false, source: null });
  await render(<PlusPurchase userId="test-account" />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Käufe wiederherstellen' }));
  const retry = await screen.findByRole('button', { name: 'Bestätigung erneut prüfen' });
  await waitFor(() => expect(retry).toBeEnabled());
  expect(screen.getByText('Die Wiederherstellung konnte für dein Konto noch nicht geprüft werden.')).toBeOnTheScreen();
  expect(screen.queryByText(/Der Store-Vorgang ist abgeschlossen/)).toBeNull();
  await fireEvent.press(retry);

  expect(await screen.findByText('Für dieses Konto wurde kein wiederherstellbares Abo gefunden.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Plus abonnieren' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Käufe wiederherstellen' })).toBeEnabled();
  expect(mockRestorePlus).toHaveBeenCalledTimes(1);
  expect(mockConfirmPlus).toHaveBeenCalledTimes(2);
  expect(mockPurchasePlus).not.toHaveBeenCalled();
});

test('a completed purchase remains pending if a repeated check finds no active server subscription yet', async () => {
  mockStoreEnabled = true;
  mockConfirmPlus.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ active: false, source: null });
  await render(<PlusPurchase userId="test-account" />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Plus abonnieren' }));
  const retry = await screen.findByRole('button', { name: 'Bestätigung erneut prüfen' });
  await waitFor(() => expect(retry).toBeEnabled());
  await fireEvent.press(retry);
  await waitFor(() => expect(retry).toBeEnabled());

  expect(screen.getByText('Der Store-Vorgang ist abgeschlossen. Die Bestätigung für dein Konto steht noch aus.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Plus abonnieren' })).toBeNull();
  expect(mockConfirmPlus).toHaveBeenCalledTimes(2);
  expect(mockPurchasePlus).toHaveBeenCalledTimes(1);
});

test('an existing Store subscription can be confirmed while new sales are paused', async () => {
  mockStoreEnabled = true;
  mockPurchaseGate.mockResolvedValueOnce(false);
  mockReadStore.mockResolvedValueOnce({ plans: [], existing: 'production' });
  await render(<PlusPurchase userId="test-account" />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Bestätigung erneut prüfen' }));

  expect(await screen.findByText('Dein Abo wurde für dieses Konto bestätigt.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Käufe wiederherstellen' })).toBeEnabled();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(mockReadStore).toHaveBeenCalledWith('test-account', false);
  expect(mockPurchasePlus).not.toHaveBeenCalled();
});

test('an active grant has the close action and a direct-entry fallback', async () => {
  mockPlus = { ...mockPlus, active: true, source: 'freigabe' };
  jest.mocked(router.canGoBack).mockReturnValue(false);
  await render(<PlusScreen />);
  expect(screen.getByText('Plus ist für dein Konto freigeschaltet')).toBeOnTheScreen();
  expect(screen.queryByText('Vielleicht später')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Schließen' }));
  expect(router.replace).toHaveBeenCalledWith('/profil');
});

test('uses numeric prices for the monthly equivalent and only compares like currencies', () => {
  expect(annualPriceDetails([mockTrialPlan, mockBasePlan], 'de')).toEqual({ monthlyEquivalent: '1,49 €', saving: 40 });
  const differentCurrency = { ...mockTrialPlan, option: { ...mockTrialPlan.option, pricingPhases: [{ price: { amountMicros: 2_490_000, currencyCode: 'USD' } }] } };
  expect(annualPriceDetails([mockBasePlan, differentCurrency], 'de').saving).toBeUndefined();
  expect(selectedPlusPlan([mockTrialPlan, mockBasePlan], planKey(mockTrialPlan))).toBe(mockTrialPlan);
  expect(selectedPlusPlan([mockBasePlan], planKey(mockTrialPlan))).toBe(mockBasePlan);
});

afterEach(() => {
  mockStoreEnabled = false;
  mockPlus = { ...mockPlus, active: false, source: null, until: null };
  jest.mocked(router.canGoBack).mockReturnValue(true);
  mockPurchasePlus.mockClear();
  mockRestorePlus.mockClear();
  mockConfirmPlus.mockClear();
});
