import './red/native-mocks';
import { render, screen, userEvent } from '@testing-library/react-native';

import { Onboarding } from '@/components/onboarding';
import { Tutorial, TUTORIAL_CARDS, TutorialHint } from '@/components/tutorial';
import { mockState } from './red/fixtures';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

test('the tutorial has exactly 5 cards with at most 2 sentences each', () => {
  expect(TUTORIAL_CARDS.map((card) => card.title)).toEqual(['Dein Korb', 'Ein Markt oder zwei', 'Einkaufsmodus', 'Gemeinsam einkaufen', 'Preise mit Datum']);
  for (const card of TUTORIAL_CARDS) expect(sentences(card.text).length).toBeLessThanOrEqual(2);
});

test('the tutorial can be skipped at any time', async () => {
  const onClose = jest.fn();
  await render(<Tutorial onClose={onClose} />);
  const user = userEvent.setup();
  expect(screen.getByText('Dein Korb')).toBeOnTheScreen();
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
  expect(prices?.text).toBe('Jeder Preis zeigt, wann er beobachtet wurde. Im Markt kann der Preis abweichen.');
});

// docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 5: früher „Teilen und Konto“.
test('the sharing card is „Gemeinsam einkaufen“ with the text of the first-start slide', () => {
  const sharing = TUTORIAL_CARDS.find((card) => card.key === 'teilen');
  expect(sharing?.title).toBe('Gemeinsam einkaufen');
  expect(sharing?.text).toBe('Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort.');
});

test('onboarding has no page „Kurze Einführung?“: „Standort später einrichten“ finishes right away', async () => {
  mockState.completeOnboarding.mockClear();
  await render(<Onboarding />);
  const user = userEvent.setup();
  for (let index = 0; index < 4; index += 1) await user.press(screen.getByText(index < 3 ? 'Weiter' : "Los geht's"));
  await user.press(screen.getByText('Standort später einrichten'));
  expect(mockState.completeOnboarding).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Kurze Einführung?')).not.toBeOnTheScreen();
});

describe('TutorialHint', () => {
  afterEach(() => {
    mockState.tutorialHint = false;
  });

  test('a short card without „Neu:“ that can be opened or dismissed', async () => {
    (mockState as { tutorialHint: unknown }).tutorialHint = 'new';
    mockState.markTutorialSeen.mockClear();
    await render(<TutorialHint />);
    expect(screen.getByText('Kurze Einführung')).toBeOnTheScreen();
    expect(screen.getByText('5 Karten, etwa eine Minute.')).toBeOnTheScreen();
    expect(screen.queryByText(/Neu:/)).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText('Nicht jetzt'));
    expect(mockState.markTutorialSeen).toHaveBeenCalledTimes(1);
  });

  test('after an older version it names the new card „Gemeinsam einkaufen“', async () => {
    (mockState as { tutorialHint: unknown }).tutorialHint = 'updated';
    await render(<TutorialHint />);
    expect(screen.getByText('Jetzt mit „Gemeinsam einkaufen“.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kurze Einführung ansehen' })).toBeOnTheScreen();
  });
});
