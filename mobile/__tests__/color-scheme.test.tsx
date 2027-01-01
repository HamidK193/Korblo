import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Appearance, Pressable, Text } from 'react-native';

import { SchemeCurtain } from '@/components/scheme-curtain';
import { Colors, DarkColors, LightColors, type ColorScheme } from '@/constants/theme';
import { ColorSchemeProvider, useThemePreference } from '@/lib/color-scheme';

// Wechsel Hell/Dunkel ohne Flackern: zuerst zeichnet React im neuen Schema, erst danach ziehen
// Appearance und der Fensterhintergrund (expo-system-ui) nach; ein Vorhang deckt den Neuaufbau ab.

const mockEvents: string[] = [];
jest.mock('expo-system-ui', () => ({
  setBackgroundColorAsync: jest.fn(async (color: string) => {
    mockEvents.push(`window:${color}`);
  }),
}));

function Probe({ scheme }: { scheme: ColorScheme }) {
  const { setPreference } = useThemePreference();
  mockEvents.push(`render:${scheme}`);
  return (
    <Pressable accessibilityRole="button" onPress={() => setPreference(scheme === 'light' ? 'dark' : 'light')}>
      <Text>{`Schema ${scheme}`}</Text>
    </Pressable>
  );
}

beforeEach(() => {
  mockEvents.length = 0;
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation((value) => {
    mockEvents.push(`appearance:${value}`);
  });
});

afterEach(() => jest.restoreAllMocks());

test('setPreference(dark) zeichnet zuerst dunkel, danach folgen Appearance und Fensterhintergrund', async () => {
  await render(<ColorSchemeProvider>{(scheme) => <Probe scheme={scheme} />}</ColorSchemeProvider>);
  await screen.findByText('Schema light');
  // Schon beim ersten Lesen der Einstellung: Fensterhintergrund in der Seitenfarbe.
  await waitFor(() => expect(mockEvents).toContain(`window:${LightColors.background}`));

  mockEvents.length = 0;
  await fireEvent.press(screen.getByRole('button'));
  await screen.findByText('Schema dark');
  await waitFor(() => expect(mockEvents).toContain(`window:${DarkColors.background}`));
  const firstDark = mockEvents.indexOf('render:dark');
  expect(firstDark).toBeGreaterThanOrEqual(0);
  expect(mockEvents.indexOf('appearance:dark')).toBeGreaterThan(firstDark);
  expect(mockEvents.indexOf(`window:${DarkColors.background}`)).toBeGreaterThan(firstDark);
  expect(Colors.text).toBe(DarkColors.text);
  mockEvents.length = 0;
  await fireEvent.press(screen.getByRole('button'));
  await screen.findByText('Schema light');
  await waitFor(() => expect(mockEvents).toContain(`window:${LightColors.background}`));
  expect(mockEvents).toContain('appearance:light');
  expect(Colors.text).toBe(LightColors.text);
  expect(Colors.card).toBe(LightColors.card);
});

describe('Vorhang beim Wechsel', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('erscheint beim ersten Zeichnen nicht', async () => {
    await render(<SchemeCurtain scheme="light" />);
    expect(screen.queryByTestId('scheme-curtain', { includeHiddenElements: true })).toBeNull();
  });

  test('liegt sofort in der Seitenfarbe des neuen Schemas über allem und verschwindet danach', async () => {
    const view = await render(<SchemeCurtain scheme="light" />);
    await view.rerender(<SchemeCurtain scheme="dark" />);
    const curtain = screen.getByTestId('scheme-curtain', { includeHiddenElements: true });
    expect(curtain).toHaveStyle({ backgroundColor: DarkColors.background });
    expect(curtain.props.pointerEvents).toBe('auto');

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('scheme-curtain', { includeHiddenElements: true })).toBeNull();
  });
});
