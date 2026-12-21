import { render, screen } from '@testing-library/react-native';

// Durchgang 13.12.2026: Die Vergleichstabelle auf „Korblo Plus“ hatte dünne und fette Haken und einen Strich, der
// wie eine leere Zelle wirkte. Jetzt gleiche Symbole in beiden Spalten; jede Zeile liest sich als ein Satz.

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/state/family-state', () => ({ useFamily: () => ({ session: null }) }));

import PlusScreen from '@/app/plus';

test('the comparison shows no text ticks or dashes and reads each row as one sentence', async () => {
  await render(<PlusScreen />);
  expect(screen.queryByText('✓')).toBeNull();
  expect(screen.queryByText('–')).toBeNull();
  expect(screen.getByLabelText('Preisvergleich & Korb: kostenlos enthalten, Plus enthalten')).toBeOnTheScreen();
  expect(screen.getByLabelText('Wer kauft gerade was: kostenlos nicht enthalten, Plus enthalten')).toBeOnTheScreen();
  expect(screen.getByLabelText('Preisalarme: kostenlos 3, Plus unbegrenzt')).toBeOnTheScreen();
});
