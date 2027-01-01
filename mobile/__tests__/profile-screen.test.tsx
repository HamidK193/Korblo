import { fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

const store = (id: string) => ({ id, name: id, address: 'TEST', latitude: 0, longitude: 0, distanceKm: 1, branchCount: 1 });
const mockStores = ['rewe', 'lidl', 'aldi', 'edeka', 'netto', 'penny', 'kaufland', 'norma'].map(store);
const baseState = {
  location: { street: '', plz: '70173', city: 'Stuttgart', radiusKm: 5, latitude: 0, longitude: 0 },
  storesFromOsm: true,
  stores: mockStores,
  activeStoreIds: mockStores.map((item) => item.id),
  trips: [] as { finishedAt: string; estimatedSaving: number }[],
  restartOnboarding: jest.fn(),
  priceData: { kind: 'live', loadedAt: '2026-12-12T08:00:00.000Z', reloading: false },
};
let mockState = baseState;
let mockFamily: { session: { user: { email: string } } | null; households: unknown[]; signOut: jest.Mock; deleteAccount: jest.Mock } = {
  session: null, households: [], signOut: jest.fn(async () => undefined), deleteAccount: jest.fn(async () => undefined),
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/state/price-alerts-state', () => ({ useAlertsInbox: () => ({ unreadCount: 2 }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
const mockRouter = { push: jest.fn() };
const mockGlobalPush = jest.fn(() => {
  throw new Error('The imperative router is unavailable before the first render has finished.');
});
jest.mock('expo-router', () => ({
  router: { push: mockGlobalPush },
  useRouter: () => mockRouter,
}));
jest.mock('@/i18n/language', () => ({
  ...jest.requireActual('@/i18n/language'),
  LANGUAGE_PREVIEW_ENABLED: true,
}));

import ProfileScreen from '@/app/(tabs)/profil';

beforeEach(() => {
  mockState = baseState;
  mockFamily = { ...mockFamily, session: null };
  mockRouter.push.mockClear();
  mockGlobalPush.mockClear();
});

test('signed out: groups Einkauf, App and Hilfe, no group Konto and nothing that moved elsewhere', async () => {
  await render(<ProfileScreen />);
  for (const title of ['EINKAUF', 'APP', 'HILFE']) expect(screen.getByText(title)).toBeOnTheScreen();
  expect(screen.queryByText('KONTO')).not.toBeOnTheScreen();
  expect(screen.getByText('Du nutzt Korblo ohne Konto.')).toBeOnTheScreen();
  expect(screen.getByText('Mehr gemeinsame Körbe, bis zu sechs Personen pro Gruppe und unbegrenzte Preisalarme.')).toBeOnTheScreen();
  for (const gone of ['Favoriten', 'Preisalarme', 'Meine Körbe', 'Datenschutz & Werbung', 'Mitteilungen einstellen', 'Werbefrei', 'Die Preis-Rangliste ist nicht käuflich.']) {
    expect(screen.queryByText(gone)).not.toBeOnTheScreen();
  }
  expect(screen.getByText('Preise sind Beobachtungen, keine garantierten Marktpreise.')).toBeOnTheScreen();
  // Darstellung als Zeile mit Hell/Dunkel darin.
  expect(screen.getAllByRole('tab')).toHaveLength(3);
  const automatic = screen.getByText('Automatisch');
  expect(automatic.props.numberOfLines).toBe(1);
  expect(automatic.props.adjustsFontSizeToFit).toBe(true);
});

test('„Anmelden“ opens the account page, „Kassenbon scannen“ the receipt scanner, Mitteilungen shows the unread count', async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Anmelden' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/konto');
  await fireEvent.press(screen.getByText('Kassenbon scannen'));
  expect(mockRouter.push).toHaveBeenCalledWith('/kassenbon');
  await fireEvent.press(screen.getByText('Mitteilungen'));
  expect(mockRouter.push).toHaveBeenCalledWith('/benachrichtigungen');
  expect(screen.getByText('2')).toBeOnTheScreen();
});

test('„Körbe verwalten“ is visible under Einkauf without signing in', async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getByText('Körbe verwalten'));
  expect(mockRouter.push).toHaveBeenCalledWith('/listen');
});

test('Sprache and Plus open from the guest profile before the global router is available', async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sprache' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/einstellungen/sprache');
  await fireEvent.press(screen.getByRole('button', { name: /^Korblo Plus,/ }));
  expect(mockRouter.push).toHaveBeenCalledWith('/plus');
  expect(mockGlobalPush).not.toHaveBeenCalled();
});

test('Standort and Meine Märkte summarise the place and the chosen markets', async () => {
  await render(<ProfileScreen />);
  expect(screen.getByText('70173 · 5 km')).toBeOnTheScreen();
  expect(screen.getByText('Alle')).toBeOnTheScreen();
});

test('without a location „Ganz Deutschland“, with some markets „3 von 8“', async () => {
  mockState = { ...baseState, storesFromOsm: false, location: { ...baseState.location, plz: '', city: '' }, activeStoreIds: ['rewe', 'lidl', 'aldi'] };
  await render(<ProfileScreen />);
  expect(screen.getByText('Ganz Deutschland')).toBeOnTheScreen();
  expect(screen.getByText('3 von 8')).toBeOnTheScreen();
});

test('Datenquellen shows „Demo“ only with demo or offline data', async () => {
  await render(<ProfileScreen />);
  expect(screen.queryByText('Demo')).not.toBeOnTheScreen();
  expect(screen.queryByText(/Demo-Daten/)).not.toBeOnTheScreen();

  for (const kind of ['demo', 'offline']) {
    mockState = { ...baseState, priceData: { ...baseState.priceData, kind } };
    await render(<ProfileScreen />);
    expect(screen.getByText('Demo')).toBeOnTheScreen();
    expect(screen.getByText(/· Demo-Daten/)).toBeOnTheScreen();
  }

  mockState = { ...baseState, priceData: { ...baseState.priceData, kind: 'cached' } };
  await render(<ProfileScreen />);
  expect(screen.queryByText('Demo')).not.toBeOnTheScreen();
});

test('the savings line appears only for amounts above 0 €', async () => {
  const month = new Date().toISOString().slice(0, 7);
  mockState = { ...baseState, trips: [{ finishedAt: `${month}-02T10:00:00.000Z`, estimatedSaving: 0 }] };
  await render(<ProfileScreen />);
  expect(screen.queryByText(/gespart \(geschätzt\)/)).not.toBeOnTheScreen();

  mockState = { ...baseState, trips: [{ finishedAt: `${month}-02T10:00:00.000Z`, estimatedSaving: 3.4 }] };
  await render(<ProfileScreen />);
  expect(screen.getByText(/^Im \S+ ca\. 3,40\s€ gespart \(geschätzt\)$/)).toBeOnTheScreen();
});

test('signed in: the group Konto has Abmelden and Konto löschen', async () => {
  mockFamily = { ...mockFamily, session: { user: { email: 'mia@example.org' } } };
  await render(<ProfileScreen />);
  expect(screen.getByText('KONTO')).toBeOnTheScreen();
  expect(screen.getByText('Angemeldet als mia@example.org')).toBeOnTheScreen();
  // Lange Adressen bleiben mit großer Systemschrift vollständig lesbar.
  expect(screen.getByText('Angemeldet als mia@example.org').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Angemeldet als mia@example.org').props.maxFontSizeMultiplier).toBe(0);
  expect(screen.getByText('M')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Anmelden' })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Abmelden'));
  expect(mockFamily.signOut).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Konto löschen')).toBeOnTheScreen();
});

test('Hilfe: „Korblo weiterempfehlen“ shares the recommendation text via the system', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  try {
    await render(<ProfileScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Korblo weiterempfehlen' }));
    expect(share).toHaveBeenCalledWith({ message: 'Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de' });
  } finally {
    share.mockRestore();
  }
});
