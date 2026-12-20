import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import RootLayout from '@/app/_layout';

jest.mock('expo-router', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return {
    router: { navigate: jest.fn() },
    DefaultTheme: { colors: {} },
    DarkTheme: { colors: {} },
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
    Stack: Object.assign(() => React.createElement(Text, null, 'Produktansicht'), { Screen: () => null }),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('@/components/system-states', () => ({ ErrorState: () => null }));
jest.mock('@/components/onboarding', () => ({
  Onboarding: ({ onSearch }: { onSearch: () => void }) =>
    require('react').createElement(require('react-native').Button, { title: 'Produkte suchen', onPress: onSearch }),
}));
jest.mock('@/components/location-setup', () => ({ LocationSetup: () => {
  const React = require('react');
  return React.createElement(require('react-native').Text, null, 'Standort-Pflicht');
} }));
let mockInitiallyOnboarded = true;
jest.mock('@/state/app-state', () => {
  const React = require('react');
  const Context = React.createContext(null);
  return {
    AppStateProvider: ({ children }: { children: React.ReactNode }) => {
      const [onboarded, setOnboarded] = React.useState(mockInitiallyOnboarded);
      const value = { loaded: true, onboarded, storesFromOsm: false, completeOnboarding: () => setOnboarded(true) };
      return React.createElement(Context.Provider, { value }, children);
    },
    useAppState: () => React.useContext(Context),
  };
});
jest.mock('@/state/family-state', () => ({ FamilyProvider: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/state/plus-state', () => ({ PlusProvider: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/state/price-alerts-state', () => ({ PriceAlertsProvider: ({ children }: { children: React.ReactNode }) => children }));

test('E8: after skipping onboarding, an absent location cannot block the first product view', async () => {
  await render(<RootLayout />);
  expect(await screen.findByText('Produktansicht')).toBeOnTheScreen();
  expect(screen.queryByText('Standort-Pflicht')).not.toBeOnTheScreen();
});


test('the first-run search action opens the search tab once the navigator is mounted', async () => {
  mockInitiallyOnboarded = false;
  await render(<RootLayout />);
  expect(screen.queryByText('Produktansicht')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Produkte suchen' }));
  expect(screen.getByText('Produktansicht')).toBeOnTheScreen();
  expect(router.navigate).toHaveBeenCalledTimes(1);
  expect(router.navigate).toHaveBeenCalledWith('/suche');
});
