import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { StoreBadge } from '@/components/ui';
import { CHAIN_BADGES } from '@/data/chain-badges';
import { chains, type StoreId } from '@/data/stores';
import { CHAIN_LOGOS_KEY, parseChainLogos, resetChainLogosForTests, useChainLogo } from '@/lib/chain-logos';

// Markt-Logos nur aus der Datenbank (Tabelle chain_logos); ohne Logo ein Kürzel in Kettenfarbe.

let mockAnswer: (value: unknown) => void = () => undefined;
const mockFrom = jest.fn((_table: string) => ({
  select: () => ({ abortSignal: () => new Promise((resolve) => { mockAnswer = resolve; }) }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Image = (props: { accessibilityLabel?: string; onError?: () => void; source?: { uri?: string } }) =>
    React.createElement(View, { testID: 'chain-logo', accessibilityLabel: props.accessibilityLabel, onError: props.onError, source: props.source });
  return { Image: Object.assign(Image, { prefetch: jest.fn(async () => true) }) };
});

const base = 'https://x.supabase.co/storage/v1/object/public/logos';

beforeEach(async () => {
  resetChainLogosForTests();
  mockFrom.mockClear();
  mockAnswer = () => undefined;
  await AsyncStorage.clear();
});

// Offene Abfrage beantworten, damit kein Zeitlimit-Timer übrig bleibt.
afterEach(async () => {
  await act(async () => mockAnswer({ data: [], error: null }));
});

test('ungültige Zeilen (fremde Kette, http-Adresse) werden verworfen', () => {
  const logos = parseChainLogos([
    { chain_id: 'rewe', logo_url: `${base}/rewe.png` },
    { chain_id: 'tegut', logo_url: `${base}/tegut.png` },
    { chain_id: 'lidl', logo_url: 'http://unsicher.example/lidl.png' },
    { chain_id: 'aldi', logo_url: null },
    null,
  ]);
  expect([...(logos ?? [])]).toEqual([['rewe', `${base}/rewe.png`]]);
  expect(parseChainLogos({ rows: [] })).toBeUndefined();
});

function LogoProbe({ storeId }: { storeId: StoreId }) {
  return <Text>{useChainLogo(storeId) ?? 'kein Logo'}</Text>;
}

test('die gespeicherte Liste erscheint vor der Antwort der Datenbank, danach gilt die neue', async () => {
  await AsyncStorage.setItem(CHAIN_LOGOS_KEY, JSON.stringify([{ chain_id: 'rewe', logo_url: `${base}/rewe-alt.png` }]));
  await render(<LogoProbe storeId="rewe" />);
  await screen.findByText(`${base}/rewe-alt.png`);
  expect(mockFrom).toHaveBeenCalledWith('chain_logos');

  await act(async () => mockAnswer({ data: [{ chain_id: 'rewe', logo_url: `${base}/rewe.png` }], error: null }));
  await screen.findByText(`${base}/rewe.png`);
  await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(CHAIN_LOGOS_KEY))!)).toEqual([
    { chain_id: 'rewe', logo_url: `${base}/rewe.png` },
  ]));
});

test('fehlt die Tabelle, bleibt es ohne Fehlermeldung beim Kürzel', async () => {
  await render(<StoreBadge storeId="lidl" />);
  await act(async () => mockAnswer({ data: null, error: { message: 'relation "chain_logos" does not exist' } }));
  expect(screen.getByLabelText('Lidl')).toHaveTextContent('Li');
});

test('StoreBadge: ohne Logo das Kürzel, mit Logo ein Bild, nach einem Ladefehler wieder das Kürzel', async () => {
  await render(<StoreBadge storeId="rewe" />);
  expect(screen.getByLabelText('Rewe')).toHaveTextContent('Re');
  expect(screen.queryByTestId('chain-logo')).toBeNull();

  await act(async () => mockAnswer({ data: [{ chain_id: 'rewe', logo_url: `${base}/rewe.png` }], error: null }));
  const image = await screen.findByTestId('chain-logo');
  expect(image.props.accessibilityLabel).toBe('Rewe');
  expect(image.props.source).toEqual({ uri: `${base}/rewe.png` });

  await fireEvent(image, 'error');
  expect(screen.queryByTestId('chain-logo')).toBeNull();
  expect(screen.getByLabelText('Rewe')).toHaveTextContent('Re');
});

test('groß zeigt das Kürzel den Kettennamen in Kurzform', async () => {
  await render(<StoreBadge storeId="kaufland" size="large" />);
  expect(screen.getByLabelText('Kaufland')).toHaveTextContent('Kaufl.');
});

// Relative Leuchtdichte nach WCAG.
function luminance(hex: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

test('jede Kette hat ein Kürzel (≤ 2 Zeichen), eine Kurzform (≤ 6) und Kontrast von mindestens 4,5:1', () => {
  expect(Object.keys(CHAIN_BADGES).sort()).toEqual(chains.map((chain) => chain.id).sort());
  for (const [id, badge] of Object.entries(CHAIN_BADGES)) {
    expect(badge.short.length).toBeLessThanOrEqual(2);
    expect(badge.label.length).toBeLessThanOrEqual(6);
    const [light, dark] = [luminance(badge.bg), luminance(badge.fg)].sort((a, b) => b - a);
    expect({ id, ok: (light + 0.05) / (dark + 0.05) >= 4.5 }).toEqual({ id, ok: true });
  }
});
