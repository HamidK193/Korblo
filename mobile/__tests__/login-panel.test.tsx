import { fireEvent, render, screen } from '@testing-library/react-native';

import { LoginPanel } from '@/components/login-panel';

// Test Betreiber 13.12.2026: Die Meldung bei einer gescheiterten Google-Anmeldung nennt den Code,
// damit ein Fehlerbild sagt, woran es liegt (10 = App-Fingerabdruck bei Google nicht eingetragen).
// Seit 15.12.2026 auch ohne Code einen kurzen Grund (Supabase lehnt Google-Tokens ohne Code ab).

const mockSignInWithGoogle = jest.fn();
jest.mock('@/lib/social-auth', () => ({
  appleNativeAvailable: async () => false,
  enabledProviders: async () => ['google'],
  signInWithApple: jest.fn(),
  signInWithGoogle: () => mockSignInWithGoogle(),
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

test('without a code the message names status and reason', async () => {
  mockSignInWithGoogle.mockRejectedValueOnce(Object.assign(new Error('Bad ID token'), { status: 400 }));
  await render(<LoginPanel />);
  await fireEvent.press(screen.getByText('Mit Google fortfahren'));
  expect(await screen.findByText('Die Anmeldung mit Google hat nicht geklappt (Fehler 400: Bad ID token).')).toBeOnTheScreen();
});

test('without code, status or text the message stays as before', async () => {
  mockSignInWithGoogle.mockRejectedValueOnce(new Error(''));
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
