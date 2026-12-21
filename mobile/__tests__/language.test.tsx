import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import LanguageScreen from '@/app/einstellungen/sprache';
import { AppText } from '@/components/ui';
import { systemLanguage, translate } from '@/i18n/catalog';
import { LANGUAGE_STORAGE_KEY, LanguageProvider, useLanguage } from '@/i18n/language';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'fr-FR' }, { languageTag: 'tr-TR' }] }));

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
