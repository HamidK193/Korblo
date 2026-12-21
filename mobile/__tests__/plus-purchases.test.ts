import type { SubscriptionOption } from 'react-native-purchases';

import { assertPurchaseAccount, confirmPlusWithServer, PURCHASES_AVAILABLE, storePhaseKind, storePlans } from '@/lib/plus-purchases';

const account = '6b9bcf34-efd0-4bac-9470-fc00384ce34e';
const other = 'e7487295-2165-4c0c-859c-1d3d4d13ed27';
const mockGetSession = jest.fn();
const mockGetUser = jest.fn();
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession(), getUser: (jwt: string) => mockGetUser(jwt) },
    functions: { invoke: (name: string, args: object) => mockInvoke(name, args) },
  },
}));
jest.mock('react-native-purchases', () => { throw new Error('SDK must not be loaded in preview'); });

beforeEach(() => {
  jest.clearAllMocks();
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: account }, access_token: 'fixture-jwt' } }, error: null });
  mockGetUser.mockResolvedValue({ data: { user: { id: account } }, error: null });
  mockInvoke.mockResolvedValue({ data: { active: true, source: 'abo', until: '2099-12-01T00:00:00.000Z' }, error: null });
});

test('preview with no native module is safe and does not initialize RevenueCat', () => {
  expect(PURCHASES_AVAILABLE).toBe(false);
});

test('the Edge confirmation uses the authenticated account and an empty body', async () => {
  await expect(confirmPlusWithServer(account.toUpperCase())).resolves.toMatchObject({ active: true, source: 'abo' });
  expect(mockGetUser).toHaveBeenCalledWith('fixture-jwt');
  expect(mockInvoke).toHaveBeenCalledWith('plus-refresh', {
    body: {}, headers: { Authorization: 'Bearer fixture-jwt' },
  });
});

test('a guest, an anonymous user and a changed account cannot confirm a purchase', async () => {
  for (const session of [null, { user: { id: account, is_anonymous: true } }, { user: { id: other } }]) {
    mockGetSession.mockResolvedValueOnce({ data: { session }, error: null });
    await expect(assertPurchaseAccount(account)).rejects.toThrow('account changed');
  }
  mockInvoke.mockImplementationOnce(async () => {
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { id: other } } }, error: null });
    return { data: { active: true, source: 'abo' } };
  });
  await expect(confirmPlusWithServer(account)).rejects.toThrow('account changed');
});

const annualPeriod = { unit: 'YEAR', value: 1, iso8601: 'P1Y' };
const annualPhase = { billingPeriod: annualPeriod, price: { amountMicros: 12990000, formatted: '12,99 €' } };
const annual = {
  id: 'jahr', storeProductId: 'plus:jahr', isBasePlan: true, billingPeriod: annualPeriod,
  pricingPhases: [annualPhase],
} as SubscriptionOption;

test('explicit founder option wins over another active trial; unknown offers fall back to the base plan', () => {
  const unrelated = { ...annual, id: 'jahr:test14', isBasePlan: false };
  const phases = [
    { billingPeriod: { unit: 'DAY', value: 14, iso8601: 'P14D' }, price: { amountMicros: 0, formatted: '0,00 €' } },
    { billingPeriod: annualPeriod, price: { amountMicros: 9990000, formatted: '9,99 €' } },
    annualPhase,
  ];
  const founder = { ...unrelated, id: 'jahr:gruender', pricingPhases: phases } as SubscriptionOption;
  const options = [unrelated, annual, founder];
  expect(storePlans(options, { year: 'jahr:gruender' })[0].option).toBe(founder);
  expect(storePlans(options, { year: 'jahr:other' })[0].option).toBe(annual);
  expect(storePlans(options)[0].option).toBe(annual);
  expect(founder.pricingPhases.map((phase, index) => storePhaseKind(phase, index === phases.length - 1)))
    .toEqual(['trial', 'intro', 'renewal']);
});
