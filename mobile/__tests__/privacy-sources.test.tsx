import { render, screen } from '@testing-library/react-native';

import { CONTACT_EMAIL } from '@/constants/app';
import { getLegalDocument } from '@/data/legal';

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
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

import PrivacyScreen from '@/app/einstellungen/datenschutz';
import SourcesScreen from '@/app/einstellungen/datenquellen';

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

test('privacy screen explains that the consent switches have no effect yet', async () => {
  await render(<PrivacyScreen />);
  expect(screen.getByText(new RegExp(NO_TOOLS.slice(0, 40)))).toBeTruthy();
  expect(screen.getByText(/die beiden Schalter wirken deshalb noch nicht/)).toBeTruthy();
  expect(screen.queryByText(/Warenkorb|finanziert sich über/)).toBeNull();
});

test('data sources page lists every source the Android app uses with its licence', async () => {
  await render(<SourcesScreen />);
  for (const name of ['Open Prices', 'Prospekt-Angebote', 'Meldungen aus der App', 'Open Food Facts', 'OpenStreetMap',
    'KI-Produktbilder', 'Händlerlogos', 'Schrift Fredoka']) expect(screen.getByText(name)).toBeTruthy();
  expect(screen.getByText(/Angebotsportal kaufDA/)).toBeTruthy();
  expect(screen.getByText('SIL Open Font License 1.1')).toBeTruthy();
  expect(screen.getByText('CC BY-SA 3.0, wie das Vorlage-Foto')).toBeTruthy();
  expect(screen.getAllByText('ODbL').length).toBe(2);
});
