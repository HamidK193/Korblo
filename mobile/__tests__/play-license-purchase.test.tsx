import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { PlayLicensePurchase } from '@/components/play-license-purchase';
import { sandboxAppUserId as customer } from '@/lib/play-license-test-config';

const mockGetCustomer = jest.fn();
const mockGetId = jest.fn();
const mockGetOfferings = jest.fn();
const mockPurchase = jest.fn();
const mockRestore = jest.fn();
const authorize = jest.fn();
jest.mock('@/lib/play-license-test-config', () => ({
  PLAY_LICENSE_TEST_CONFIGURED: true, sandboxSdkKey: 'goog_fixture', sandboxAppUserId: 'korblo-play-sandbox-123',
}));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    isConfigured: async () => true,
    invalidateCustomerInfoCache: async () => {},
    getAppUserID: () => mockGetId(),
    getCustomerInfo: () => mockGetCustomer(),
    getOfferings: () => mockGetOfferings(),
    restorePurchases: () => mockRestore(),
    purchaseSubscriptionOption: (option: unknown) => mockPurchase(option),
  },
}));

const option = (year: boolean, micros = year ? 9990000 : 990000) => {
  const id = year ? 'jahr' : 'monat';
  return {
    id: `${id}:test14`, storeProductId: `plus:${id}`, isBasePlan: false, tags: [], pricingPhases: [
      { billingPeriod: { iso8601: 'P14D' }, price: { amountMicros: 0 }, offerPaymentMode: 'FREE_TRIAL' },
      { recurrenceMode: 1, billingPeriod: { iso8601: year ? 'P1Y' : 'P1M' },
        price: { currencyCode: 'EUR', amountMicros: micros, formatted: year ? '9,99 €' : '0,99 €' } },
    ],
  };
};
const offerings = (...subscriptionOptions: unknown[]) => ({
  all: { standard: { availablePackages: [{ product: { subscriptionOptions } }] } },
});
const empty = { originalAppUserId: customer, entitlements: { active: {} }, allPurchasedProductIdentifiers: [] };
const proof = (plan: string, overrides = {}) => ({
  ...empty, entitlements: { active: { plus: {
    identifier: 'plus', isActive: true, isSandbox: true, store: 'PLAY_STORE',
    productIdentifier: 'plus', productPlanIdentifier: plan, ...overrides,
  } } },
});

beforeEach(async () => {
  jest.resetAllMocks();
  await AsyncStorage.clear();
  authorize.mockResolvedValue(true);
  mockGetId.mockResolvedValue(customer);
  mockGetCustomer.mockResolvedValue(empty);
  mockGetOfferings.mockResolvedValue(offerings(option(false), option(true)));
});

test.each([['monat', 'open'], ['jahr', 'open-year']])('selects only the requested %s trial and restores it on demand', async (plan, button) => {
  const info = proof(plan);
  mockPurchase.mockResolvedValue({ customerInfo: info });
  mockRestore.mockResolvedValue(info);
  await render(<PlayLicensePurchase authorize={authorize} />);
  await fireEvent.press(await screen.findByTestId(`play-sandbox.${button}`));
  expect(mockPurchase).toHaveBeenCalledWith(option(plan === 'jahr'));
  expect(await screen.findByText('Google-Play-Testkauf bestätigt.')).toBeOnTheScreen();
  mockGetCustomer.mockResolvedValue(info);
  await fireEvent.press(screen.getByTestId('play-sandbox.refresh'));
  expect(mockRestore).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('play-sandbox.restore'));
  expect(await screen.findByText('Google-Play-Testkauf wiederhergestellt.')).toBeOnTheScreen();
  expect(mockRestore).toHaveBeenCalledTimes(1);
  expect(mockPurchase).toHaveBeenCalledTimes(1);
});

test('wrong price or missing tester gate never enables the annual test', async () => {
  mockGetOfferings.mockResolvedValueOnce(offerings(option(false), option(true, 10000000)));
  const view = await render(<PlayLicensePurchase authorize={authorize} />);
  expect(await screen.findByTestId('play-sandbox.open')).toBeOnTheScreen();
  expect(screen.queryByTestId('play-sandbox.open-year')).toBeNull();
  await view.unmount();
  await render(<PlayLicensePurchase />);
  expect(await screen.findByTestId('play-sandbox.open')).toBeOnTheScreen();
  expect(screen.queryByTestId('play-sandbox.open-year')).toBeNull();
});

test.each(['access', 'id', 'plan', 'store', 'live'])('restore blocks a change in %s before the native call', async (change) => {
  mockGetCustomer.mockResolvedValue(proof('monat'));
  await render(<PlayLicensePurchase authorize={authorize} />);
  const restore = await screen.findByTestId('play-sandbox.restore');
  if (change === 'access') authorize.mockResolvedValue(false);
  if (change === 'id') mockGetId.mockResolvedValue('other');
  if (change === 'plan') mockGetCustomer.mockResolvedValue(proof('jahr'));
  if (change === 'store') mockGetCustomer.mockResolvedValue(proof('monat', { store: 'APP_STORE' }));
  if (change === 'live') mockGetCustomer.mockResolvedValue(proof('monat', { isSandbox: false }));
  await fireEvent.press(restore);
  expect(mockRestore).not.toHaveBeenCalled();
  expect(screen.queryByTestId('play-sandbox.restore')).toBeNull();
});

test('a different original customer cannot confirm restore', async () => {
  mockGetCustomer.mockResolvedValue(proof('jahr'));
  mockRestore.mockResolvedValue({ ...proof('jahr'), originalAppUserId: 'other' });
  await render(<PlayLicensePurchase authorize={authorize} />);
  await fireEvent.press(await screen.findByTestId('play-sandbox.restore'));
  expect(await screen.findByText('Wiederherstellung nicht bestätigt.')).toBeOnTheScreen();
});

test('a fresh installation can restore the same licensed customer without cached entitlement or trial offers', async () => {
  mockGetOfferings.mockResolvedValue(offerings());
  mockRestore.mockResolvedValue(proof('monat'));
  await render(<PlayLicensePurchase authorize={authorize} />);
  await fireEvent.press(await screen.findByTestId('play-sandbox.restore'));
  expect(await screen.findByText('Google-Play-Testkauf wiederhergestellt.')).toBeOnTheScreen();
  expect(mockPurchase).not.toHaveBeenCalled();
});
