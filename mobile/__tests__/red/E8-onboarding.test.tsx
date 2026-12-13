import './native-mocks';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Onboarding } from '@/components/onboarding';
import { mockState } from './fixtures';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

test('E8: a fresh install reaches products by skipping without an account or location gate', async () => {
  mockState.completeOnboarding.mockClear();
  await render(<Onboarding />);
  const user = userEvent.setup();
  await user.press(screen.getByText('Überspringen'));
  // One tap is within the <=3-tap acceptance budget; skipping completes the whole flow.
  expect(mockState.completeOnboarding).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Willkommen bei Korblo')).not.toBeOnTheScreen();
  // Keine Darstellungswahl mehr in der Einführung (Ursache für Flackern beim Wechsel Hell/Dunkel).
  expect(screen.queryByText('Darstellung')).not.toBeOnTheScreen();
});
