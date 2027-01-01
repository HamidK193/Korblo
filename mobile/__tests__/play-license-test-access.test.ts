import type { Session } from '@supabase/supabase-js';

const approvedDigest = 'a'.repeat(64);
const mockCurrentUser = jest.fn();
const mockVerifiedUser = jest.fn();
const mockDigest = jest.fn();
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: (_algorithm: string, value: string) => mockDigest(value),
}));
jest.mock('@/lib/play-license-test-config', () => ({ PLAY_LICENSE_TEST_CONFIGURED: true }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: (jwt: string) => mockVerifiedUser(jwt), getSession: () => mockCurrentUser() } },
}));

const user = { id: 'tester-id', email: '  Tester@example.com  ', email_confirmed_at: '2026-12-30' };
const session = { user, access_token: 'fixture-jwt' } as Session;

let access: typeof import('@/lib/play-license-test-access');
beforeAll(() => {
  const saved = process.env.EXPO_PUBLIC_PLAY_SANDBOX_TESTER_EMAIL_SHA256;
  try {
    process.env.EXPO_PUBLIC_PLAY_SANDBOX_TESTER_EMAIL_SHA256 = approvedDigest;
    access = jest.requireActual('@/lib/play-license-test-access');
  } finally {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_PLAY_SANDBOX_TESTER_EMAIL_SHA256;
    else process.env.EXPO_PUBLIC_PLAY_SANDBOX_TESTER_EMAIL_SHA256 = saved;
  }
});

beforeEach(() => {
  jest.resetAllMocks();
  mockVerifiedUser.mockResolvedValue({ data: { user }, error: null });
  mockCurrentUser.mockResolvedValue({ data: { session }, error: null });
  mockDigest.mockResolvedValue(approvedDigest);
});

test('only the confirmed account with the licensed email opens the Play checkout', async () => {
  await expect(access.playLicenseTestAllowed(session)).resolves.toBe(true);
  expect(mockVerifiedUser).toHaveBeenCalledWith('fixture-jwt');
  expect(mockDigest).toHaveBeenCalledWith('tester@example.com');
  mockDigest.mockResolvedValue('b'.repeat(64));
  await expect(access.playLicenseTestAllowed(session)).resolves.toBe(false);
});

test('a guest, an unconfirmed email or an account switch closes the checkout', async () => {
  await expect(access.playLicenseTestAllowed(null)).resolves.toBe(false);
  expect(mockVerifiedUser).not.toHaveBeenCalled();
  mockVerifiedUser.mockResolvedValueOnce({ data: { user: { ...user, email_confirmed_at: null } }, error: null });
  await expect(access.playLicenseTestAllowed(session)).resolves.toBe(false);
  mockCurrentUser.mockResolvedValueOnce({ data: { session: { user: { ...user, id: 'other' } } }, error: null });
  await expect(access.playLicenseTestAllowed(session)).resolves.toBe(false);
});
