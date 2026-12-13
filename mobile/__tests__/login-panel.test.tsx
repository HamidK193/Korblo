import { fireEvent, render, screen } from '@testing-library/react-native';

import { LoginPanel } from '@/components/login-panel';

// Test Betreiber 13.12.2026: Die Meldung bei einer gescheiterten Google-Anmeldung nennt jetzt den Code,
// damit ein Fehlerbild sagt, woran es liegt (10 = App-Fingerabdruck bei Google nicht eingetragen).

const mockSignInWithGoogle = jest.fn();
jest.mock('@/lib/social-auth', () => ({
  appleNativeAvailable: async () => false,
  enabledProviders: async () => ['google'],
  signInWithApple: jest.fn(),
  signInWithGoogle: () => mockSignInWithGoogle(),
  signInErrorCode: (error: { code?: string }) => error?.code,
}));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ available: true, sendCode: jest.fn(), verifyCode: jest.fn() }),
}));

test('a failed Google sign-in names the error code', async () => {
  mockSignInWithGoogle.mockRejectedValueOnce(Object.assign(new Error('google'), { code: '10' }));
  await render(<LoginPanel />);
  await fireEvent.press(screen.getByText('Mit Google fortfahren'));
  expect(await screen.findByText('Die Anmeldung mit Google hat nicht geklappt (Fehler 10).')).toBeOnTheScreen();
});

test('without a code the message stays as before', async () => {
  mockSignInWithGoogle.mockRejectedValueOnce(new Error('offline'));
  await render(<LoginPanel />);
  await fireEvent.press(screen.getByText('Mit Google fortfahren'));
  expect(await screen.findByText('Die Anmeldung mit Google hat nicht geklappt.')).toBeOnTheScreen();
});

// Durchgang 13.12.2026: Auf der Seite „Anmelden“ (Konto) steht der Titel nur im Kopf, nicht noch einmal im Inhalt.
test('the heading „Anmelden oder registrieren“ can be left out where the page already says „Anmelden“', async () => {
  const view = await render(<LoginPanel />);
  expect(await screen.findByText('Anmelden oder registrieren')).toBeOnTheScreen();
  await view.unmount();
  await render(<LoginPanel heading={false} />);
  expect(await screen.findByText('Mit E-Mail fortfahren')).toBeOnTheScreen();
  expect(screen.queryByText('Anmelden oder registrieren')).toBeNull();
});
