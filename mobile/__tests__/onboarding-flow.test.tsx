import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { Onboarding } from '@/components/onboarding';

// Einrichtung fortsetzen: Mit gesuchtem Standort beginnt sie bei „Märkte“, die Zurücktaste geht einen
// Schritt zurück, und danach geht es ohne die Seite „Kurze Einführung?“ direkt zu Start.
const mockStores = ['rewe', 'lidl', 'aldi', 'edeka', 'netto', 'penny', 'kaufland', 'norma'].map((id, index) => ({
  id, name: id.toUpperCase(), address: 'TEST', latitude: 0, longitude: 0, distanceKm: index + 0.5, branchCount: 1,
}));
const mockState = {
  storesFromOsm: true,
  completeOnboarding: jest.fn(),
  stores: mockStores,
  activeStoreIds: ['rewe', 'lidl', 'aldi'],
  toggleStore: jest.fn(),
  location: { plz: '70173', city: 'Stuttgart', radiusKm: 5 },
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/components/location-setup', () => ({
  LocationSetup: () => {
    const React = require('react');
    return React.createElement(require('react-native').Text, null, 'PLZ-Formular');
  },
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

// Zurücktaste: der zuletzt angemeldete Handler (wie bei Android, neueste zuerst).
let handlers: (() => boolean | null | undefined)[] = [];
beforeEach(() => {
  handlers = [];
  mockState.storesFromOsm = true;
  mockState.completeOnboarding.mockClear();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => { handlers = handlers.filter((item) => item !== handler); } };
  });
});
afterEach(() => jest.restoreAllMocks());

async function pressBack(): Promise<boolean> {
  let handled = false;
  await act(async () => {
    handled = Boolean(handlers[handlers.length - 1]?.());
  });
  return handled;
}

test('with a searched location the setup continues at „Märkte“ with all stores on one compact list', async () => {
  await render(<Onboarding />);
  expect(screen.getByText('Deine Märkte')).toBeOnTheScreen();
  expect(screen.getByLabelText('Schritt 2 von 2')).toBeOnTheScreen();
  expect(screen.getAllByRole('checkbox')).toHaveLength(8);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'LIDL, 1,5 km' }));
  expect(mockState.toggleStore).toHaveBeenCalledWith('lidl');
});

test('the back key goes Märkte → Standort → slide 4 → slide 3 …, the system takes over on slide 1', async () => {
  await render(<Onboarding />);
  expect(await pressBack()).toBe(true);
  expect(screen.getByText('PLZ-Formular')).toBeOnTheScreen();
  // Die Fortschrittsleiste steht auch beim Standort.
  expect(screen.getByLabelText('Schritt 1 von 2')).toBeOnTheScreen();
  expect(await pressBack()).toBe(true);
  expect(screen.getByLabelText('Seite 4 von 4')).toBeOnTheScreen();
  expect(screen.getByText("Los geht's")).toBeOnTheScreen();
  expect(await pressBack()).toBe(true);
  expect(screen.getByLabelText('Seite 3 von 4')).toBeOnTheScreen();
  expect(await pressBack()).toBe(true);
  expect(screen.getByLabelText('Seite 2 von 4')).toBeOnTheScreen();
  expect(await pressBack()).toBe(true);
  expect(screen.getByLabelText('Seite 1 von 4')).toBeOnTheScreen();
  expect(await pressBack()).toBe(false);
});

test('the intro has no theme choice („Darstellung“)', async () => {
  mockState.storesFromOsm = false;
  await render(<Onboarding />);
  expect(screen.getByLabelText('Seite 1 von 4')).toBeOnTheScreen();
  expect(screen.queryByText(/Darstellung/)).not.toBeOnTheScreen();
  // Folie 2 ist noch verborgen (nur die sichtbare Folie liest TalkBack vor).
  expect(screen.getByText(/ob ein Markt reicht/, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText(/Darstellung/, { includeHiddenElements: true })).toBeNull();
});

// docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 5: neue Folie nach „Einkauf clever aufteilen“.
test('slide 3 is „Gemeinsam einkaufen“, right after „Einkauf clever aufteilen“', async () => {
  mockState.storesFromOsm = false;
  await render(<Onboarding />);
  const titles = screen.getAllByRole('header', { includeHiddenElements: true }).map((node) => node.props.children);
  expect(titles).toEqual(['Angebote vergleichen, bevor du losgehst', 'Einkauf clever aufteilen', 'Gemeinsam einkaufen', 'Ehrliche Preise mit Datum']);
  expect(screen.getByText('Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort.', {
    includeHiddenElements: true,
  })).toBeTruthy();
});

// Durchgang 13.12.: „Preise sind Beobachtungen, im Markt kann er abweichen.“ – Bezug falsch; wie auf dem iPhone.
test('the last slide says „im Markt kann der Preis abweichen“', async () => {
  mockState.storesFromOsm = false;
  await render(<Onboarding />);
  expect(
    screen.getByText('Jeder Preis zeigt, wann er beobachtet wurde. Preise sind Beobachtungen, im Markt kann der Preis abweichen.', {
      includeHiddenElements: true,
    })
  ).toBeTruthy();
});

test('„Weiter (n ausgewählt)“ finishes the setup without the page „Kurze Einführung?“', async () => {
  await render(<Onboarding />);
  await fireEvent.press(screen.getByText('Weiter (3 ausgewählt)'));
  expect(mockState.completeOnboarding).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Kurze Einführung?')).not.toBeOnTheScreen();
});
