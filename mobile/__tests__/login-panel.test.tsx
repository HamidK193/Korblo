import { fireEvent, render, screen } from '@testing-library/react-native';

import { LoginPanel } from '@/components/login-panel';

// Test Betreiber 13.12.2026: Die Meldung bei einer gescheiterten Google-Anmeldung nennt den Code,
// damit ein Fehlerbild sagt, woran es liegt (10 = App-Fingerabdruck bei Google nicht eingetragen).
// Seit 15.12.2026 auch ohne Code einen kurzen Grund (Supabase lehnt Google-Tokens ohne Code ab).

const mockSignInWithGoogle = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockSendCode = jest.fn();
jest.mock('@/lib/social-auth', () => ({
  appleNativeAvailable: async () => false,
  enabledProviders: async () => ['google'],
  signInWithApple: jest.fn(),
  signInWithGoogle: () => mockSignInWithGoogle(),
}));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ available: true, sendCode: mockSendCode, verifyCode: jest.fn(), signInWithPassword: mockSignInWithPassword }),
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

test('password sign-in keeps the original password, clears it and supports switching back to code', async () => {
  mockSignInWithPassword.mockRejectedValueOnce(new Error('private technical detail'));
  await render(<LoginPanel />);
  await fireEvent.press(screen.getByText('Mit E-Mail fortfahren'));
  await fireEvent.changeText(screen.getByLabelText('E-Mail-Adresse'), ' test@domain.example ');
  await fireEvent.press(screen.getByText('Mit Passwort anmelden'));
  expect(screen.getByLabelText('Passwort').props.secureTextEntry).toBe(true);
  expect(screen.getByText('Anmelden')).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Passwort'), ' with spaces ');
  await fireEvent.press(screen.getByText('Anmelden'));
  expect(mockSignInWithPassword).toHaveBeenCalledWith('test@domain.example', ' with spaces ');
  expect(mockSendCode).not.toHaveBeenCalled();
  expect(await screen.findByText('Anmeldung fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Passwort').props.value).toBe('');
  await fireEvent.press(screen.getByText('Mit E-Mail-Code anmelden'));
  expect(screen.queryByLabelText('Passwort')).toBeNull();
  await fireEvent.press(screen.getByText('Code per E-Mail senden'));
  expect(mockSendCode).toHaveBeenCalledTimes(1);
});

test('one-time-code verification remains separate from password sign-in', async () => {
  await render(<LoginPanel emailOnly />);
  expect(screen.queryByText('Mit Passwort anmelden')).toBeNull();
  expect(screen.getByText('Code per E-Mail senden')).toBeOnTheScreen();
});
