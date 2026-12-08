import './red/native-mocks';
import { render, screen, userEvent } from '@testing-library/react-native';

import { Onboarding } from '@/components/onboarding';
import { Tutorial, TUTORIAL_CARDS } from '@/components/tutorial';
import { mockState } from './red/fixtures';

test('the tutorial can be skipped at any time', async () => {
  const onClose = jest.fn();
  await render(<Tutorial onClose={onClose} />);
  const user = userEvent.setup();
  expect(screen.getByText('Deine Liste')).toBeOnTheScreen();
  await user.press(screen.getByText('Überspringen'));
  expect(onClose).toHaveBeenCalledWith(false);
});

test('the tutorial can be completed with Weiter, Zurück works on the way', async () => {
  const onClose = jest.fn();
  await render(<Tutorial onClose={onClose} />);
  const user = userEvent.setup();
  expect(screen.queryByText('Zurück')).not.toBeOnTheScreen();
  await user.press(screen.getByText('Weiter'));
  expect(screen.getByLabelText(`Karte 2 von ${TUTORIAL_CARDS.length}`)).toBeOnTheScreen();
  await user.press(screen.getByText('Zurück'));
  expect(screen.getByLabelText(`Karte 1 von ${TUTORIAL_CARDS.length}`)).toBeOnTheScreen();
  for (let index = 1; index < TUTORIAL_CARDS.length; index += 1) await user.press(screen.getByText('Weiter'));
  expect(screen.getByLabelText(`Karte ${TUTORIAL_CARDS.length} von ${TUTORIAL_CARDS.length}`)).toBeOnTheScreen();
  await user.press(screen.getByText("Los geht's"));
  expect(onClose).toHaveBeenCalledWith(true);
});

test('the price card explains the date in one sentence', () => {
  const prices = TUTORIAL_CARDS.find((card) => card.key === 'preise');
  expect(prices?.text).toContain('Das Datum unten rechts zeigt, wann der Preis beobachtet wurde.');
});

test('onboarding ends with an optional offer; „Direkt loslegen“ finishes without the tutorial', async () => {
  mockState.completeOnboarding.mockClear();
  mockState.markTutorialSeen.mockClear();
  await render(<Onboarding />);
  const user = userEvent.setup();
  for (let index = 0; index < 3; index += 1) await user.press(screen.getByText(index < 2 ? 'Weiter' : "Los geht's"));
  await user.press(screen.getByText('Standort später einrichten'));
  expect(screen.getByText('Kurze Einführung?')).toBeOnTheScreen();
  expect(mockState.completeOnboarding).not.toHaveBeenCalled();
  await user.press(screen.getByText('Direkt loslegen'));
  expect(mockState.markTutorialSeen).toHaveBeenCalledTimes(1);
  expect(mockState.completeOnboarding).toHaveBeenCalledTimes(1);
});

test('the account card explains that lists are the same in the app and on korblo.de', () => {
  const account = TUTORIAL_CARDS.find((card) => card.key === 'konto');
  expect(account?.text).toContain('korblo.de');
  expect(account?.text).toContain('Ohne Konto bleiben deine Listen nur auf diesem Gerät.');
});
