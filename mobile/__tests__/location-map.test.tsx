import { act, configure, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { branchesWithin, branchSummary } from '@/lib/branch-summary';

import { mockFitBounds } from './mocks/maplibre';

// Karte im Standort-Blatt (Betreiberwunsch 12.12.2026): Kreis und Filialen folgen dem Umkreis sofort,
// ohne Speichern und ohne Neuladen; darunter Anzahl und Quellen wie auf dem iPhone.

type TestBranch = { key: string; uuid: string; chainId: string; address: string; latitude: number; longitude: number; distanceKm: number };
// Auf einem Raster verteilt, damit sich die Kacheln beim Maßstab für 5 km nicht überdecken.
const branch = (key: string, chainId: string, distanceKm: number): TestBranch => {
  const n = Number(key) - 1;
  return { key, uuid: `uuid-${key}`, chainId, address: `Königstr. ${key}, 70173 Stuttgart`,
    latitude: 48.77 + ((n % 3) - 1) * 0.03, longitude: 9.18 + (Math.floor(n / 3) - 1) * 0.04, distanceKm };
};
const ALL = [branch('1', 'rewe', 0.3), branch('2', 'aldi', 0.4), branch('3', 'edeka', 0.8), branch('4', 'lidl', 1.2), branch('5', 'netto', 2), branch('6', 'penny', 3.5), branch('7', 'kaufland', 8)];
const nearbyResult = (radiusKm: number) => {
  const branches = ALL.filter((b) => b.distanceKm <= radiusKm);
  const stores = branches.map((b) => ({ id: b.chainId, name: b.chainId, address: b.address, latitude: b.latitude, longitude: b.longitude, distanceKm: b.distanceKm, branchCount: 1, uuid: b.uuid }));
  return { stores, branches };
};

const mockState = {
  location: { street: '', plz: '70173', city: 'Stuttgart', radiusKm: 5, latitude: 48.77, longitude: 9.18 },
  setLocation: jest.fn(),
  ...nearbyResult(5),
  storesFromOsm: true,
};
const mockFindNearby = jest.fn();

jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/osm', () => ({ findNearbyStores: (...args: unknown[]) => mockFindNearby(...args) }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('expo-image', () => ({ Image: () => null }));
// eslint-disable-next-line import/first
import LocationScreen from '@/app/einstellungen/standort';

// Die Karte ist für TalkBack ausgeblendet (MapLibre gibt Marker nicht weiter); die Tests zum Bild der Karte
// suchen darum auch in ausgeblendeten Teilen. Was TalkBack erreicht, prüft der letzte Test ausdrücklich.
configure({ defaultIncludeHiddenElements: true });

beforeEach(() => {
  mockFindNearby.mockReset();
  mockState.setLocation.mockReset();
});

test('summary line reads like on the iPhone', () => {
  expect(branchSummary(branchesWithin(ALL, 5), 5)).toBe('6 Filialen von 6 Märkten im Umkreis von 5 km');
  expect(branchSummary([ALL[0]], 2)).toBe('1 Filiale von 1 Markt im Umkreis von 2 km');
  expect(branchSummary([ALL[0], { ...ALL[0], key: 'x' }], 2)).toBe('2 Filialen von 1 Markt im Umkreis von 2 km');
  expect(branchSummary([], 2)).toBe('Keine Filiale der unterstützten Ketten im Umkreis von 2 km');
  expect(branchesWithin(ALL, 1).map((b) => b.key)).toEqual(['1', '2', '3']);
});

test('the map shows circle, one marker per branch with address and distance, summary and sources', async () => {
  await render(<LocationScreen />);
  expect(screen.getByText('Kreis 5000 m')).toBeTruthy();
  expect(screen.getByText('6 Filialen von 6 Märkten im Umkreis von 5 km')).toBeTruthy();
  expect(screen.getByLabelText('Rewe, Königstr. 1, 70173 Stuttgart, 0,3 km')).toBeTruthy();
  expect(screen.queryByLabelText(/^Kaufland,/)).toBeNull();
  // OpenStreetMap-Karte (seit 0.0.10, Google Maps blieb im Play-Build grau): Nennung von Kacheln und Daten.
  expect(screen.getByText('Karte: OpenFreeMap © OpenMapTiles · Daten und Filialen: © OpenStreetMap-Mitwirkende')).toBeTruthy();
});

test('tapping a branch shows its address and distance at the bottom of the map, the cross hides it', async () => {
  await render(<LocationScreen />);
  expect(screen.queryByTestId('map-selected-branch')).toBeNull();
  await fireEvent.press(screen.getByTestId('marker-filiale-3'));
  expect(screen.getByTestId('map-selected-branch')).toBeTruthy();
  expect(screen.getByText('Königstr. 3, 70173 Stuttgart · 0,8 km')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Filiale schließen'));
  expect(screen.queryByTestId('map-selected-branch')).toBeNull();
});

test('changing the radius moves the circle at once and keeps the chips usable while markets load', async () => {
  const pending: ((value: ReturnType<typeof nearbyResult>) => void)[] = [];
  mockFindNearby.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
  await render(<LocationScreen />);

  await fireEvent.press(screen.getByLabelText('2 Kilometer'));
  expect(screen.getByText('Kreis 2000 m')).toBeTruthy();
  expect(screen.getByText('5 Filialen von 5 Märkten im Umkreis von 2 km · wird aktualisiert …')).toBeTruthy();
  expect(screen.queryByLabelText(/^Penny,/)).toBeNull();

  // Noch während der Suche weiter umstellen: kein Sperren, kein Warten.
  await fireEvent.press(screen.getByLabelText('10 Kilometer'));
  expect(screen.getByText('Kreis 10000 m')).toBeTruthy();
  expect(mockFindNearby).toHaveBeenCalledTimes(2);

  // Die ältere Antwort (2 km) kommt zuletzt an und wird verworfen; gespeichert wird nur 10 km.
  await act(async () => pending[1](nearbyResult(10)));
  await act(async () => pending[0](nearbyResult(2)));
  expect(screen.getByText('7 Filialen von 7 Märkten im Umkreis von 10 km')).toBeTruthy();
  expect(screen.getByLabelText(/^Kaufland, .*, 8 km$/)).toBeTruthy();
  expect(mockState.setLocation).toHaveBeenCalledTimes(1);
  expect(mockState.setLocation.mock.calls[0][0]).toMatchObject({ radiusKm: 10, plz: '70173' });
});

test('branches lying on top of each other become one tile with a counter instead of a pile of markers', async () => {
  const saved = mockState.branches;
  mockState.branches = [...saved, { ...saved[0], key: '1b', uuid: 'uuid-1b', chainId: 'aldi', distanceKm: 0.35 }, { ...saved[0], key: '1c', uuid: 'uuid-1c', chainId: 'lidl', distanceKm: 0.5 }];
  try {
    await render(<LocationScreen />);
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getByLabelText('Rewe und 2 weitere Filialen')).toBeTruthy();
    // Die übrigen Filialen stehen einzeln.
    expect(screen.getByLabelText('Edeka, Königstr. 3, 70173 Stuttgart, 0,8 km')).toBeTruthy();
    // Tipp auf die Gruppe zoomt hinein.
    mockFitBounds.mockClear();
    await fireEvent.press(screen.getByTestId('marker-filiale-1'));
    expect(mockFitBounds).toHaveBeenCalledWith(expect.any(Array), { duration: 350 });
  } finally {
    mockState.branches = saved;
  }
});

// Rundgang 0.0.11: TalkBack fand auf der Karte keine einzige Filiale. Jetzt ist die Karte für TalkBack
// ausgeblendet, und mit Screenreader stehen darunter die nächsten Filialen mit Anschrift und Entfernung.
test('TalkBack skips the map and reads the nearest branches as a list instead', async () => {
  const hidden = { includeHiddenElements: false };
  await render(<LocationScreen />);
  expect(screen.queryByLabelText('Rewe, Königstr. 1, 70173 Stuttgart, 0,3 km', hidden)).toBeNull();
  expect(screen.queryByText('Nächste Filialen', hidden)).toBeNull();
  expect(screen.getByText('6 Filialen von 6 Märkten im Umkreis von 5 km', hidden)).toBeOnTheScreen();
  await screen.unmount();

  const spy = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  try {
    await render(<LocationScreen />);
    expect(await screen.findByRole('header', { name: 'Nächste Filialen', ...hidden })).toBeOnTheScreen();
    expect(screen.getByText('Rewe, Königstr. 1, 70173 Stuttgart, 0,3 km', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Penny, Königstr. 6, 70173 Stuttgart, 3,5 km', hidden)).toBeOnTheScreen();
    expect(screen.queryByText(/^Kaufland,/, hidden)).toBeNull();
  } finally {
    spy.mockRestore();
  }
});
