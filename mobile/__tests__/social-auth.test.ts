import { AppState, Platform } from 'react-native';

import { signInErrorReason } from '@/lib/sign-in-error';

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
// Die App ist vorn: Der Browser-Ausweg wartet dann nur die kurze Beruhigung ab (BROWSER_SETTLE_MS).
Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });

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
  const { signInWithGoogle } = loadAndroid();
  const failure = await signInWithGoogle().catch((error: unknown) => error);
  expect(signInErrorReason(failure)).toBe('bad_jwt');
  expect(mockOpenAuthSession).not.toHaveBeenCalled();
});

// Test Betreiber 15.12.2026: Google-Fenster gescheitert, Supabase sah nur /authorize, kein Browserfenster und eine
// Meldung ohne Code. Jetzt nennt die Meldung beide Schritte; der Browser öffnet erst, wenn die App wieder vorn ist.
test('if the browser closes after the fallback, the reason names both steps', async () => {
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  mockOpenAuthSession.mockResolvedValueOnce({ type: 'dismiss' });
  const { signInWithGoogle } = loadAndroid();
  const failure = await signInWithGoogle().catch((error: unknown) => error);
  expect(signInErrorReason(failure)).toBe('10, Browser: dismiss');
});

test('a browser error or a return without code names both steps', async () => {
  const { signInWithGoogle } = loadAndroid();
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  mockOpenAuthSession.mockRejectedValueOnce(new Error('WebBrowser is already open, only one can be open at a time'));
  expect(signInErrorReason(await signInWithGoogle().catch((error: unknown) => error)))
    .toBe('10, Browser: WebBrowser is already open, only one can be open at a time');
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  mockOpenAuthSession.mockResolvedValueOnce({ type: 'success', url: 'korblo://auth/callback?error_description=redirect+not+allowed' });
  expect(signInErrorReason(await signInWithGoogle().catch((error: unknown) => error))).toBe('10, Browser: redirect not allowed');
});

test('the fallback browser opens in the app’s own task', async () => {
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
  const { signInWithGoogle } = loadAndroid();
  await signInWithGoogle();
  expect(mockOpenAuthSession).toHaveBeenCalledWith(expect.any(String), 'korblo://auth/callback', { createTask: false });
});

test('the callback page and the browser session share one code exchange', async () => {
  const { completeAuthFromUrl } = loadAndroid();
  await Promise.all([completeAuthFromUrl('korblo://auth/callback?code=same'), completeAuthFromUrl('korblo://auth/callback?code=same')]);
  expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
});

test('the short reason: code first, else status and first line of the text, else the text', () => {
  expect(signInErrorReason(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }))).toBe('10');
  expect(signInErrorReason(Object.assign(new Error('Bad ID token.'), { status: 400 }))).toBe('400: Bad ID token');
  expect(signInErrorReason(new Error('no auth code'))).toBe('no auth code');
  expect(signInErrorReason(new Error(`${'x'.repeat(80)}\nzweite Zeile`))).toBe(`${'x'.repeat(59)}…`);
  expect(signInErrorReason(Object.assign(new Error(''), { status: 0 }))).toBeUndefined();
  expect(signInErrorReason(undefined)).toBeUndefined();
});

test('the fallback waits until the app is back in front, at most 3 s', async () => {
  Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
  const listeners: ((state: string) => void)[] = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (state: string) => void) => {
    listeners.push(listener);
    return { remove: jest.fn() };
  }) as never);
  try {
    mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' }));
    const { signInWithGoogle } = loadAndroid();
    const done = signInWithGoogle();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mockOpenAuthSession).not.toHaveBeenCalled();
    listeners.forEach((listener) => listener('active'));
    await expect(done).resolves.toBe('ok');
    expect(mockOpenAuthSession).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  }
});
