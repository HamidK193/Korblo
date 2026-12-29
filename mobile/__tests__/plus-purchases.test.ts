import type { PricingPhase, SubscriptionOption } from 'react-native-purchases';

import { assertPurchaseAccount, confirmPlusWithServer, PURCHASES_AVAILABLE, storePlans } from '@/lib/plus-purchases';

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

const annualPeriod = { unit: 'YEAR', value: 1, iso8601: 'P1Y' } as PricingPhase['billingPeriod'];
const annualPhase: PricingPhase = {
  billingPeriod: annualPeriod, price: { amountMicros: 9990000, formatted: '9,99 €', currencyCode: 'EUR' },
  recurrenceMode: 1, billingCycleCount: null, offerPaymentMode: null,
};
const annual = {
  id: 'jahr', storeProductId: 'plus:jahr', isBasePlan: true, tags: [], billingPeriod: annualPeriod,
  pricingPhases: [annualPhase],
} as SubscriptionOption;
const freePhase = {
  billingPeriod: { unit: 'DAY', value: 14, iso8601: 'P14D' },
  price: { amountMicros: 0, formatted: '0,00 €', currencyCode: 'EUR' },
  recurrenceMode: 2, billingCycleCount: 1, offerPaymentMode: 'FREE_TRIAL',
} as PricingPhase;
const annualTrial = { ...annual, id: 'jahr:test14', isBasePlan: false, pricingPhases: [freePhase, annualPhase] };

test('presents the account’s exact 14-day option with its actual renewal price', () => {
  const monthlyPeriod = { unit: 'MONTH', value: 1, iso8601: 'P1M' } as PricingPhase['billingPeriod'];
  const monthlyPrice = { amountMicros: 990000, formatted: '0,99 €', currencyCode: 'EUR' };
  const monthlyPhase = { ...annualPhase, billingPeriod: monthlyPeriod, price: monthlyPrice };
  const twoWeeks = {
    ...freePhase, billingPeriod: { ...freePhase.billingPeriod, iso8601: 'P2W', unit: 'WEEK', value: 2 },
    recurrenceMode: 3, billingCycleCount: null, offerPaymentMode: null,
  } as PricingPhase;
  const monthlyTrial = {
    ...annualTrial, id: 'monat:test14', storeProductId: 'plus:monat', pricingPhases: [twoWeeks, monthlyPhase],
  };
  const plans = storePlans([annual, annualTrial, monthlyTrial]);
  expect(plans).toEqual([
    { option: monthlyTrial, period: 'month', price: '0,99 €', hasTrial: true },
    { option: annualTrial, period: 'year', price: '9,99 €', hasTrial: true },
  ]);
  expect(plans[1].option).toBe(annualTrial);
});

test('falls back to the regular store plan when a trial is missing or has other terms', () => {
  const firstYear = { ...annualPhase, recurrenceMode: 3 as const, offerPaymentMode: 'SINGLE_PAYMENT' as const } as PricingPhase;
  const sevenDays = { ...freePhase, billingPeriod: { ...freePhase.billingPeriod, iso8601: 'P7D', value: 7 } };
  const otherOffers = [
    { ...annualTrial, id: 'jahr:gruender' },
    { ...annualTrial, pricingPhases: [freePhase, firstYear, annualPhase] },
    { ...annualTrial, pricingPhases: [sevenDays, annualPhase] },
    { ...annualTrial, tags: ['rc-ignore-offer'] },
    { ...annualTrial, tags: ['rc-customer-center'] },
    { ...annualTrial, isPrepaid: true },
    { ...annualTrial, installmentsInfo: { commitmentPaymentsCount: 12 } } as SubscriptionOption,
  ];
  expect(storePlans([annual])).toEqual([{ option: annual, period: 'year', price: '9,99 €', hasTrial: false }]);
  for (const offer of otherOffers) {
    expect(storePlans([offer, annual])[0].option).toBe(annual);
  }
});

test('never describes a prepaid or finite phase as automatic renewal', () => {
  const prepaid = { ...annual, isPrepaid: true };
  const finite = { ...annual, pricingPhases: [{ ...annualPhase, recurrenceMode: 2 as const }] };
  const free = { ...annual, pricingPhases: [{ ...annualPhase, price: freePhase.price }] };
  expect(storePlans([prepaid, finite, free])).toEqual([]);
});
