import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { CONTACT_EMAIL } from '@/constants/app';
import { getLegalDocument, LOGO_SOURCE_TEXT } from '@/data/legal';

const mockState = {
  priceData: { kind: 'live', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false },
  consent: { personalizedAds: false, analytics: false },
  updateConsent: jest.fn(),
  resetAllData: jest.fn(),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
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

import PrivacyScreen from '@/app/einstellungen/datenschutz';
import SourcesScreen from '@/app/einstellungen/datenquellen';
import LegalScreen from '@/app/einstellungen/rechtliches';

const NO_TOOLS = 'Korblo nutzt derzeit keine Werbe- oder Analyse-Werkzeuge. Sollte sich das ändern, fragen wir vorher nach deiner Einwilligung.';

test('help mail goes to support@, the Impressum keeps hallo@', () => {
  expect(CONTACT_EMAIL).toBe('support@korblo.de');
  expect(getLegalDocument('impressum')?.body.join('\n')).toContain('hallo@korblo.de');
});

test('privacy text says no ad or analytics tools and covers camera, notifications, corrections, receipts and deletion', () => {
  const text = getLegalDocument('datenschutz')!.body.join('\n');
  expect(text).toContain(NO_TOOLS);
  for (const topic of ['Kamera:', 'Mitteilungen:', 'Korrekturen:', 'Kassenbons:', 'Konto löschen:']) expect(text).toContain(topic);
  expect(text).not.toMatch(/Warenkorb|nur mit deiner Einwilligung eingesetzt/);
});

test('the old privacy page only forwards to „Rechtliches“', async () => {
  await render(<PrivacyScreen />);
  expect(screen.getByText('Weiter zu /einstellungen/rechtliches')).toBeTruthy();
});

test('„Rechtliches“ has the documents and „Deine Daten“, no ad or statistics switches', async () => {
  await render(<LegalScreen />);
  for (const title of ['Impressum', 'Datenschutzerklärung', 'Nutzungsbedingungen', 'Lizenzen & Marken', 'Daten exportieren', 'Alle Daten löschen']) {
    expect(screen.getByText(title)).toBeTruthy();
  }
  expect(screen.getByText('DEINE DATEN')).toBeTruthy();
  expect(screen.getByText('Dein Konto löschst du im Profil unter Konto.')).toBeTruthy();
  expect(screen.getByText(/Korblo nutzt keine Werbe- oder Analyse-Werkzeuge\./)).toBeTruthy();
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByText(/Personalisierte Anzeigen|Nutzungsstatistik|Alle ablehnen|Alle akzeptieren|Hilfe und Kontakt|Rangliste/)).toBeNull();
});

test('the logo text says the logos come from the database, never that they are shipped with the app', () => {
  expect(LOGO_SOURCE_TEXT).toContain('aus der eigenen Datenbank');
  expect(LOGO_SOURCE_TEXT).toContain('Kürzel in der Farbe des Markts');
  expect(LOGO_SOURCE_TEXT).not.toMatch(/mitgeliefert/);
  expect(getLegalDocument('lizenzen')?.body.join('\n')).toContain(LOGO_SOURCE_TEXT);
  expect(getLegalDocument('datenschutz')?.body.join('\n')).toContain('Profil → Rechtliches → Alle Daten löschen');
});

test('data sources page lists every source the Android app uses with its licence', async () => {
  await render(<SourcesScreen />);
  for (const name of ['Open Prices', 'Prospekt-Angebote', 'Meldungen aus der App', 'Open Food Facts', 'OpenStreetMap',
    'KI-Produktbilder', 'Händlerlogos', 'Schrift Fredoka']) expect(screen.getByText(name)).toBeTruthy();
  expect(screen.getByText(/Angebotsportal kaufDA/)).toBeTruthy();
  expect(screen.getByText('SIL Open Font License 1.1')).toBeTruthy();
  expect(screen.getByText('CC BY-SA 3.0, wie das Vorlage-Foto')).toBeTruthy();
  expect(screen.getAllByText('ODbL').length).toBe(1);
  // OpenStreetMap: Daten unter ODbL, Kartenkacheln von OpenFreeMap (seit 0.0.10) mit Pflichtnennung.
  expect(screen.getByText('ODbL · Karte: OpenFreeMap © OpenMapTiles')).toBeTruthy();
  expect(screen.getByText(/aus der eigenen Datenbank/)).toBeTruthy();
  expect(screen.queryByText(/mitgeliefert/)).toBeNull();
  // Neben dem Schild-Symbol muss die Zeile umbrechen dürfen (große Schrift, schmale Handys).
  expect(StyleSheet.flatten(screen.getByText('Die Preis-Rangliste ist nicht käuflich.').props.style)).toMatchObject({ flexShrink: 1 });
});
