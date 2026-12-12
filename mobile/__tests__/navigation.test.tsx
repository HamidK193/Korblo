import './red/native-mocks';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import TabLayout from '@/app/(tabs)/_layout';
import { HomeHeader } from '@/components/home-sections';

// Der Start lädt Basics-Preise über Supabase; im Test ohne Server.
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// NativeTabs als einfache Views; Props landen als testID-Angaben, damit der Test sie lesen kann.
jest.mock('expo-router/native-tabs', () => {
  const React = require('react');
  const { Text, View } = require('react-native');
  const Tabs = ({ children, labelVisibilityMode }: { children: React.ReactNode; labelVisibilityMode?: string }) =>
    React.createElement(View, { testID: 'native-tabs', accessibilityHint: labelVisibilityMode }, children);
  const Trigger = Object.assign(
    ({ children, name, accessibilityLabel }: { children: React.ReactNode; name: string; accessibilityLabel?: string }) =>
      React.createElement(View, { testID: `tab-${name}`, accessibilityLabel }, children),
    {
      Label: ({ children }: { children: React.ReactNode }) => React.createElement(Text, null, children),
      Badge: ({ children }: { children: React.ReactNode }) => React.createElement(Text, { accessibilityLabel: 'Korbanzahl' }, children),
      Icon: () => null,
    },
  );
  return { NativeTabs: Object.assign(Tabs, { Trigger }) };
});

test('E1: five tabs retain the basket badge in the required order', async () => {
  await render(<TabLayout />);
  expect(screen.getAllByText(/^(Start|Suche|Angebote|Korb|Profil)$/).map((node) => node.props.children))
    .toEqual(['Start', 'Suche', 'Angebote', 'Korb', 'Profil']);
  expect(screen.getByLabelText('Korbanzahl')).toHaveTextContent('3');
});

test('all five tabs always show their name, TalkBack reads the basket badge as „Korb, 3 Artikel“', async () => {
  await render(<TabLayout />);
  expect(screen.getByTestId('native-tabs').props.accessibilityHint).toBe('labeled');
  expect(screen.getByTestId('tab-warenkorb').props.accessibilityLabel).toBe('Korb, 3 Artikel');
});

test('Android: a fixed area in the bar colour lies over all tabs behind the status bar', async () => {
  const { Platform } = require('react-native');
  const previous = Platform.OS;
  Platform.OS = 'android';
  try {
    await render(<TabLayout />);
    // Die Fläche ist das letzte Kind neben den Tabs, liegt also über ihren Inhalten.
    const root = screen.toJSON() as { children: { props: { testID?: string; style?: Record<string, unknown>; pointerEvents?: string } }[] };
    expect(root.children).toHaveLength(2);
    const [tabs, cover] = root.children;
    expect(tabs.props.testID).toBe('native-tabs');
    expect(cover.props.pointerEvents).toBe('none');
    expect(cover.props.style).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: expect.any(String) });
  } finally {
    Platform.OS = previous;
  }
});

test('E2/E3: pressing the home search field opens the search tab with keyboard focus', async () => {
  await render(<HomeHeader />);
  await fireEvent.press(screen.getByLabelText('Produkt oder Marke suchen'));
  expect(router.navigate).toHaveBeenCalledWith({ pathname: '/suche', params: { focus: expect.any(String) } });
});
