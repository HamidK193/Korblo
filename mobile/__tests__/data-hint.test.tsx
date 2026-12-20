import { fireEvent, render, screen } from '@testing-library/react-native';

import { DataHint, OfflineBanner } from '@/components/system-states';
import type { PriceDataStatus } from '@/state/app-state';

// Die eine Daten-Hinweiskarte: vier Lagen, bei frischen Live-Daten nichts.

const mockState: { priceData: PriceDataStatus; reloadPrices: jest.Mock } = { priceData: { kind: 'live', reloading: false }, reloadPrices: jest.fn() };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

beforeEach(() => mockState.reloadPrices.mockClear());

test.each<[string, PriceDataStatus, string, boolean]>([
  ['erster Start ohne gespeicherte Preise', { kind: 'demo', reloading: true, background: true }, 'Preise werden geladen …', false],
  ['ohne Verbindung mit gespeicherten Preisen', { kind: 'cached', loadedAt: '2026-12-09T08:00:00.000Z', reloading: false }, 'Preise konnten nicht aktualisiert werden. Zuletzt geladen am 09.12.26.', true],
  ['ohne Verbindung und ohne Zwischenspeicher', { kind: 'offline', reloading: false }, 'Preise konnten nicht geladen werden. Du siehst Beispielpreise (Demo).', true],
  ['Demo-Daten', { kind: 'demo', reloading: false }, 'Demo-Daten: Beispielpreise, keine Marktpreise.', false],
])('%s: richtiger Text', async (_name, priceData, text, retry) => {
  mockState.priceData = priceData;
  await render(<OfflineBanner />);
  expect(screen.getByText(text)).toBeTruthy();
  if (retry) {
    await fireEvent.press(screen.getByRole('button', { name: 'Erneut laden' }));
    expect(mockState.reloadPrices).toHaveBeenCalledTimes(1);
  } else {
    expect(screen.queryByRole('button')).toBeNull();
  }
});

test.each<[string, PriceDataStatus]>([
  ['frische Live-Daten', { kind: 'live', loadedAt: '2026-12-12T08:00:00.000Z', reloading: false }],
  ['gespeicherte Preise, neue laden im Hintergrund', { kind: 'cached', loadedAt: '2026-12-09T08:00:00.000Z', reloading: true, background: true }],
])('%s: keine Karte', async (_name, priceData) => {
  mockState.priceData = priceData;
  await render(<DataHint />);
  expect(screen.toJSON()).toBeNull();
});
