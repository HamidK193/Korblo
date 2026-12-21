import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import LanguageScreen from '@/app/einstellungen/sprache';
import AccountScreen from '@/app/konto';
import ReceiptScanScreen from '@/app/kassenbon';
import { AppText } from '@/components/ui';
import { systemLanguage, translate } from '@/i18n/catalog';
import { LANGUAGE_STORAGE_KEY, LanguageProvider, useLanguage } from '@/i18n/language';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'fr-FR' }, { languageTag: 'tr-TR' }] }));
jest.mock('expo-router', () => {
  const router = { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('@/state/family-state', () => ({ useFamily: () => ({
  session: { user: { email: 'sample@example.test', is_anonymous: false }, access_token: 'test-token' },
}) }));
jest.mock('@/components/login-panel', () => ({ LoginPanel: () => null }));
jest.mock('@/components/receipt-review', () => ({ ReceiptReview: () => null }));
jest.mock('@/lib/receipt-ocr', () => ({ receiptOcrAvailability: () => 'expo_go' }));
jest.mock('expo-image', () => ({ Image: () => null }));

function Screen() {
  const { ready, language, t } = useLanguage();
  const [basketName] = useState('Özel sepet');
  return ready ? <><AppText>{language} · {t('tabs.basket')} · {basketName}</AppText><LanguageScreen /></> : null;
}

beforeEach(async () => { await AsyncStorage.clear(); });

test('system picks the first supported language and otherwise uses German', () => {
  expect(systemLanguage(['fr-CA', 'en-GB', 'tr-TR'])).toBe('en');
  expect(systemLanguage(['fr-FR', 'es'])).toBe('de');
  expect(translate('tr', 'account.signedIn', { email: 'sample@example.test' })).toContain('sample@example.test');
});

test('the switch keeps the mounted screen and user data, exposes selection, and survives restart', async () => {
  const previous = await render(<LanguageProvider enabled><Screen /></LanguageProvider>);
  expect(await screen.findByText('tr · Sepet · Özel sepet')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Sistem' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'English' }));
  expect(await screen.findByText('en · Basket · Özel sepet')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
  expect(await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  await previous.unmount();
  await render(<LanguageProvider enabled><Screen /></LanguageProvider>);
  await waitFor(() => expect(screen.getByRole('radio', { name: 'English' })).toBeChecked());
});

test('English account status preserves the email and translates the unavailable receipt scan', async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  await render(
    <LanguageProvider enabled>
      <AccountScreen />
      <ReceiptScanScreen />
    </LanguageProvider>,
  );
  expect(await screen.findByText('Signed in as sample@example.test.')).toBeOnTheScreen();
  expect(screen.getByText('To sign out or delete your account, go to Account in your profile.')).toBeOnTheScreen();
  expect(screen.getByText('Receipt scanning is available in the installed app')).toBeOnTheScreen();
  expect(screen.getByText(/Google Play or a test build/)).toBeOnTheScreen();
});
