import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Onboarding } from '@/components/onboarding';
import { FamilyProvider } from '@/state/family-state';
import { PlusProvider } from '@/state/plus-state';
import { PriceAlertsProvider } from '@/state/price-alerts-state';
import { AppStateProvider } from '@/state/app-state';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/prices', () => ({ ...jest.requireActual('@/lib/prices'), loadRealProducts: async () => [] }));
jest.mock('@/lib/locate', () => ({
  ...jest.requireActual('@/lib/locate'),
  locateDevice: async () => ({ status: 'granted', coords: { latitude: 48.7758, longitude: 9.1829 }, address: { street: '', plz: '70173', city: 'Stuttgart' } }),
}));
jest.mock('@/lib/place', () => ({
  ...jest.requireActual('@/lib/place'),
  findPlace: async (place: { plz: string; city: string }) => (place.plz === '70173' ? { plz: '70173', city: 'Stuttgart', latitude: 48.77, longitude: 9.18 } : undefined),
}));
jest.mock('@/lib/osm', () => {
  const actual = jest.requireActual('@/lib/osm');
  const branch = (key: string, chainId: string, distanceKm: number, member?: string) =>
    ({ key, uuid: `uuid-${key}`, chainId, member, address: 'Königstr. 1, 70173 Stuttgart', latitude: 48.77, longitude: 9.18, distanceKm });
  const branches = [branch('a', 'aldi', 0.4, 'aldi_sued'), branch('b', 'rewe', 0.3), branch('c', 'lidl', 1.2), branch('d', 'netto', 2, 'netto_md'), branch('e', 'edeka', 0.8)];
  const stores = branches.map((b) => ({ id: b.chainId, name: b.chainId.toUpperCase(), address: b.address, latitude: b.latitude, longitude: b.longitude, distanceKm: b.distanceKm, branchCount: 1, uuid: b.uuid }));
  return { ...actual, findNearbyStores: async () => ({ stores, branches }) };
});

beforeEach(() => AsyncStorage.clear());

const renderOnboarding = () => render(
  <AppStateProvider><FamilyProvider><PlusProvider><PriceAlertsProvider>
    <Onboarding />
  </PriceAlertsProvider></PlusProvider></FamilyProvider></AppStateProvider>,
);

async function toLocationStep() {
  await fireEvent.press(await screen.findByText('Weiter'));
  await fireEvent.press(await screen.findByText('Weiter'));
  await fireEvent.press(await screen.findByText("Los geht's"));
}

test('the location step asks for PLZ or place only (no street) and does not ask for permission by itself', async () => {
  await renderOnboarding();
  await toLocationStep();
  expect(await screen.findByLabelText('PLZ oder Ort')).toBeTruthy();
  expect(screen.queryByPlaceholderText(/Straße/)).toBeNull();
  expect(screen.getByText('Meinen Standort verwenden')).toBeTruthy();
  expect(screen.getByText('ungefähr, auf etwa 1–3 km')).toBeTruthy();
});

test('approximate location leads to the stores step', async () => {
  await renderOnboarding();
  await toLocationStep();
  expect(screen.getByLabelText('Schritt 1 von 2')).toBeTruthy();
  await fireEvent.press(await screen.findByText('Meinen Standort verwenden'));
  await waitFor(() => expect(screen.getByText(/Deine Märkte/)).toBeTruthy(), { timeout: 5000 });
  expect(screen.getByLabelText('Schritt 2 von 2')).toBeTruthy();
  // Kompakte Liste mit Häkchen, „Weiter“ fest unten mit der Anzahl.
  expect(screen.getAllByRole('checkbox')).toHaveLength(5);
  expect(screen.getByText(/^Weiter \(\d+ ausgewählt\)$/)).toBeTruthy();
});

test('entering a PLZ leads to the stores step', async () => {
  await renderOnboarding();
  await toLocationStep();
  await fireEvent.changeText(await screen.findByLabelText('PLZ oder Ort'), '70173');
  await fireEvent.press(screen.getByText('Märkte suchen'));
  await waitFor(() => expect(screen.getByText(/Deine Märkte/)).toBeTruthy(), { timeout: 5000 });
});

test('an unknown place shows a hint instead of crashing', async () => {
  await renderOnboarding();
  await toLocationStep();
  await fireEvent.changeText(await screen.findByLabelText('PLZ oder Ort'), '99999');
  await fireEvent.press(screen.getByText('Märkte suchen'));
  expect(await screen.findByText(/wurde nicht gefunden/)).toBeTruthy();
});
