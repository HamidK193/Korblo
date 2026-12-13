import { Platform } from 'react-native';

// Test Betreiber 13.12.2026: „Mit Google anmelden“ schlug im Play-Build fehl, ohne dass Supabase eine
// Anfrage sah (das Google-Fenster endet mit Code 10, wenn der Fingerabdruck der App-Signatur bei Google
// fehlt). Jetzt geht es dann im Browser weiter wie auf der Website.

const mockGoogle = {
  configure: jest.fn(),
  hasPlayServices: jest.fn(async () => true),
  signIn: jest.fn(),
};
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: mockGoogle,
  isSuccessResponse: (response: { type: string }) => response.type === 'success',
  statusCodes: { SIGN_IN_CANCELLED: '12501', IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE' },
}));

const mockAuth = {
  signInWithIdToken: jest.fn(async () => ({ error: null })),
  signInWithOAuth: jest.fn(async () => ({ data: { url: 'https://example.supabase.co/auth/v1/authorize?provider=google' }, error: null })),
  exchangeCodeForSession: jest.fn(async () => ({ error: null })),
};
jest.mock('@/lib/supabase', () => ({ supabase: { auth: mockAuth } }));

const mockOpenAuthSession = jest.fn();
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...args: unknown[]) => mockOpenAuthSession(...args) }));
jest.mock('expo-linking', () => ({
  createURL: (path: string) => `korblo://${path}`,
  parse: (url: string) => ({ queryParams: Object.fromEntries(new URL(url.replace('korblo://', 'https://app/')).searchParams) }),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone' },
  ExecutionEnvironment: { StoreClient: 'storeClient', Standalone: 'standalone', Bare: 'bare' },
}));

const previousOS = Platform.OS;

function loadAndroid(): typeof import('@/lib/social-auth') {
  Platform.OS = 'android';
  let loaded: typeof import('@/lib/social-auth') | undefined;
  jest.isolateModules(() => {
    loaded = require('@/lib/social-auth');
  });
  return loaded!;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOpenAuthSession.mockResolvedValue({ type: 'success', url: 'korblo://auth/callback?code=abc' });
});

afterAll(() => {
  Platform.OS = previousOS;
});

test('the native Google window hands its token to Supabase', async () => {
  mockGoogle.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'token-1' } });
  const { signInWithGoogle } = loadAndroid();
  await expect(signInWithGoogle()).resolves.toBe('ok');
  expect(mockAuth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'token-1' });
  expect(mockOpenAuthSession).not.toHaveBeenCalled();
});

test('code 10 (DEVELOPER_ERROR) in the Google window continues in the browser', async () => {
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  const { signInWithGoogle } = loadAndroid();
  await expect(signInWithGoogle()).resolves.toBe('ok');
  expect(mockAuth.signInWithIdToken).not.toHaveBeenCalled();
  expect(mockAuth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }));
  expect(mockOpenAuthSession).toHaveBeenCalledTimes(1);
  expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
});

test('cancelling the Google window stays a cancel, without the browser', async () => {
  mockGoogle.signIn.mockResolvedValueOnce({ type: 'cancelled', data: null });
  const first = loadAndroid();
  await expect(first.signInWithGoogle()).resolves.toBe('cancelled');
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('cancelled'), { code: '12501' }));
  await expect(first.signInWithGoogle()).resolves.toBe('cancelled');
  expect(mockOpenAuthSession).not.toHaveBeenCalled();
});

test('a Supabase error after a good Google token is reported, not sent to the browser', async () => {
  mockGoogle.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'token-2' } });
  mockAuth.signInWithIdToken.mockResolvedValueOnce({ error: Object.assign(new Error('bad audience'), { code: 'bad_jwt' }) } as never);
  const { signInWithGoogle, signInErrorCode } = loadAndroid();
  const failure = await signInWithGoogle().catch((error: unknown) => error);
  expect(signInErrorCode(failure)).toBe('bad_jwt');
  expect(mockOpenAuthSession).not.toHaveBeenCalled();
});

test('closing the browser after the fallback counts as a cancel', async () => {
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  mockOpenAuthSession.mockResolvedValueOnce({ type: 'cancel' });
  const { signInWithGoogle } = loadAndroid();
  await expect(signInWithGoogle()).resolves.toBe('cancelled');
});
