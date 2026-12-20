import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import config from '../app.json';
import { redirectSystemPath } from '@/app/+native-intent';
import AuthCallbackScreen from '@/app/auth/callback';
import InvitationScreen from '@/app/einladung';
import { joinHousehold } from '@/lib/family';
import { clearInvitation, currentInvitation, invitationCode } from '@/lib/group-invitation';
import { completeAuthFromUrl } from '@/lib/social-auth';

const code = 'ABCD2345';
const link = `https://korblo.de/einladung/?einladung=${code}`;
const mockRefresh = jest.fn(async () => undefined);
const mockFamily = {
  available: true, authReady: true, refresh: mockRefresh,
  session: { user: { id: 'alice', email: 'anna@example.org' } } as
    { user: { id: string; email: string; is_anonymous?: boolean } } | null,
};

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const router = { replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => false };
  return {
    router,
    useRouter: () => router,
    useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
    useNavigation: () => ({ addListener: () => () => undefined }),
  };
});
jest.mock('expo-linking', () => ({ useLinkingURL: () => 'korblo://auth/callback?code=login-code' }));
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/family', () => ({ ...jest.requireActual('@/lib/family'), joinHousehold: jest.fn() }));
jest.mock('@/lib/social-auth', () => ({ completeAuthFromUrl: jest.fn(async () => undefined) }));
jest.mock('@/components/login-panel', () => ({ LoginPanel: () => null }));

const join = jest.mocked(joinHousehold);
const openLink = (path = link, initial = true) => redirectSystemPath({ path, initial });

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockFamily, {
    available: true, authReady: true, session: { user: { id: 'alice', email: 'anna@example.org' } },
  });
  join.mockReset().mockResolvedValue('group-id');
  mockRefresh.mockReset().mockResolvedValue(undefined);
  jest.replaceProperty(Platform, 'OS', 'android');
});

afterEach(() => {
  const invite = currentInvitation();
  if (invite) clearInvitation(invite);
  jest.restoreAllMocks();
});

test('the verified manifest filter only claims the HTTPS invitation path on korblo.de', () => {
  expect(config.expo.android.intentFilters).toEqual([{
    action: 'VIEW', autoVerify: true,
    data: [{ scheme: 'https', host: 'korblo.de', pathPrefix: '/einladung/' }],
    category: ['BROWSABLE', 'DEFAULT'],
  }]);
  for (const other of [
    `https://korblo.de/app/?einladung=${code}`,
    'https://korblo.de/app/', 'korblo://auth/callback?code=login-code',
  ]) expect(openLink(other)).toBe(other);
});

test.each([
  `http://korblo.de/einladung/?einladung=${code}`,
  `https://www.korblo.de/einladung/?einladung=${code}`,
  `https://korblo.de.example/einladung/?einladung=${code}`,
  `https://example@korblo.de/einladung/?einladung=${code}`,
  `https://korblo.de:443/einladung/?einladung=${code}`,
  `https://korblo.de/app/../einladung/?einladung=${code}`,
  `korblo://einladung/?einladung=${code}`,
  `/einladung/?einladung=${code}`,
])('does not take an invitation code from %s', (url) => {
  expect(invitationCode(url)).toBeUndefined();
  expect(openLink(url)).toBe(url);
  expect(currentInvitation()).toBeUndefined();
});

test.each(['', 'BAD', 'ABCD0123', 'ABCD234ä', 'ABCD2345%0A', 'ABCD2345=', 'ABCD2345&einladung=ABCD2345', '%E0%A4%A'])(
  'rejects malformed or ambiguous values (%s) before signing in or calling the server',
  async (value) => {
    expect(openLink(`https://korblo.de/einladung/?einladung=${value}`)).toBe('/einladung');
    await render(<InvitationScreen />);
    expect(screen.getByText('Der Code ist ungültig oder abgelaufen.')).toBeOnTheScreen();
    expect(join).not.toHaveBeenCalled();
  },
);

test('cold launch waits for restored auth, then joins, refreshes and opens the returned group', async () => {
  expect(openLink()).toBe('/einladung');
  mockFamily.session = null;
  mockFamily.authReady = false;
  const view = await render(<InvitationScreen />);
  expect(screen.getByLabelText('Anmeldung wird geprüft')).toBeOnTheScreen();
  expect(join).not.toHaveBeenCalled();
  mockFamily.authReady = true;
  mockFamily.session = { user: { id: 'alice', email: 'anna@example.org' } };
  await view.rerender(<InvitationScreen />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: 'group-id' } }));
  expect(join).toHaveBeenCalledWith(code, 'anna', 'alice');
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('a guest hands a warm link through login without a second link or entering the code', async () => {
  expect(openLink('https://korblo.de/einladung/?einladung=efgh3456', false)).toBe('/einladung');
  mockFamily.session = { user: { id: 'guest', email: '', is_anonymous: true } };
  const view = await render(<InvitationScreen />);
  expect(screen.getByText('Melde dich an, um der Gruppe beizutreten.')).toBeOnTheScreen();
  expect(join).not.toHaveBeenCalled();
  mockFamily.session = { user: { id: 'alice', email: 'anna@example.org' } };
  await view.rerender(<InvitationScreen />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  expect(join).toHaveBeenCalledWith('EFGH3456', 'anna', 'alice');
});

test('a duplicate during the request and immediately after success opens the existing membership only once', async () => {
  const url = 'https://korblo.de/einladung/?einladung=JKLM4567';
  let finish!: (id: string) => void;
  join.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  openLink(url);
  const view = await render(<InvitationScreen />);
  expect(openLink(url, false)).toBeNull();
  await view.unmount();
  await render(<InvitationScreen />);
  expect(join).toHaveBeenCalledTimes(1);
  await act(() => finish('already-member-group'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/familie/[id]', params: { id: 'already-member-group' } }));
  expect(openLink(url, false)).toBeNull();
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledTimes(1);
});

test('an expired or rejected invite shows the safe message and does not navigate', async () => {
  const rejected = 'NPQR5678';
  join.mockRejectedValueOnce({ message: `invalid or expired code ${rejected}` });
  openLink(`https://korblo.de/einladung/?einladung=${rejected}`, false);
  await render(<InvitationScreen />);
  await screen.findByText('Der Code ist ungültig oder abgelaufen.');
  expect(JSON.stringify(screen.toJSON())).not.toContain(rejected);
  expect(router.replace).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('a failed refresh can be retried without consuming the invitation a second time', async () => {
  mockRefresh.mockRejectedValueOnce(new Error('Network request failed'));
  openLink('https://korblo.de/einladung/?einladung=STUV6789', false);
  await render(<InvitationScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Erneut versuchen' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  expect(join).toHaveBeenCalledTimes(1);
  expect(mockRefresh).toHaveBeenCalledTimes(2);
});

test('the browser login callback returns to an outstanding invitation', async () => {
  openLink('https://korblo.de/einladung/?einladung=WXYZ7892');
  await render(<AuthCallbackScreen />);
  await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/einladung'));
  expect(completeAuthFromUrl).toHaveBeenCalledWith('korblo://auth/callback?code=login-code');
});

test('the ordinary login callback still returns to the start', async () => {
  await render(<AuthCallbackScreen />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  expect(router.dismissTo).not.toHaveBeenCalled();
});
