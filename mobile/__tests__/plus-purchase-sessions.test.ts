import type { SubscriptionOption } from 'react-native-purchases';

const first = '6b9bcf34-efd0-4bac-9470-fc00384ce34e';
const second = 'e7487295-2165-4c0c-859c-1d3d4d13ed27';
let mockCurrent = first;
let mockStoreId: string | undefined;
let mockSales = false;
const mockConfigure = jest.fn(({ appUserID }: { appUserID: string }) => { mockStoreId = appUserID; });
const mockLogin = jest.fn(async (id: string) => { mockStoreId = id; });
const mockRestore = jest.fn(async () => ({ entitlements: { active: { plus: { isActive: true, isSandbox: true } } } }));
const mockPurchase = jest.fn(async () => ({ customerInfo: { entitlements: { active: {} } } }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: { RNPurchases: {} } }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { executionEnvironment: 'standalone' }, ExecutionEnvironment: { StoreClient: 'storeClient' } }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: () => ({ setHeader: async () => ({ data: mockSales, error: null }) }),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: mockCurrent }, access_token: 'fixture-jwt' } }, error: null }),
      getUser: async () => ({ data: { user: { id: mockCurrent } }, error: null }),
    },
  },
}));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  LOG_LEVEL: { ERROR: 'ERROR' },
  default: {
    isConfigured: async () => Boolean(mockStoreId),
    setLogLevel: async () => undefined,
    configure: (input: { appUserID: string }) => mockConfigure(input),
    getAppUserID: async () => mockStoreId,
    logIn: (id: string) => mockLogin(id),
    restorePurchases: () => mockRestore(),
    purchaseSubscriptionOption: (...args: []) => mockPurchase(...args),
  },
}));

let billing: typeof import('@/lib/plus-purchases');
const settings = { key: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, enabled: process.env.EXPO_PUBLIC_PLUS_PURCHASES_ENABLED };
beforeAll(() => {
  process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY = 'goog_fixture';
  process.env.EXPO_PUBLIC_PLUS_PURCHASES_ENABLED = 'true';
  billing = jest.requireActual('@/lib/plus-purchases');
});
afterAll(() => {
  if (settings.key === undefined) delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  else process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY = settings.key;
  if (settings.enabled === undefined) delete process.env.EXPO_PUBLIC_PLUS_PURCHASES_ENABLED;
  else process.env.EXPO_PUBLIC_PLUS_PURCHASES_ENABLED = settings.enabled;
});
beforeEach(() => {
  jest.clearAllMocks();
  mockCurrent = first;
  mockSales = false;
});

const plan = { period: 'year' as const, option: {} as SubscriptionOption };

test('paused sales do not start a buy, but restore works with the verified UUID', async () => {
  await expect(billing.purchasePlus(first, plan)).rejects.toThrow('purchases unavailable');
  expect(mockPurchase).not.toHaveBeenCalled();
  await expect(billing.restorePlus(first.toUpperCase())).resolves.toBe('sandbox');
  expect(mockConfigure).toHaveBeenCalledWith({ apiKey: 'goog_fixture', appUserID: first });
});

test('rejects a store result after a change to a different account and binds the next restore to its owner', async () => {
  mockSales = true;
  mockPurchase.mockImplementationOnce(async () => {
    mockCurrent = second;
    return { customerInfo: { entitlements: { active: {} } } };
  });
  await expect(billing.purchasePlus(first, plan)).rejects.toThrow('account changed');
  await expect(billing.restorePlus(second)).resolves.toBe('sandbox');
  expect(mockLogin).toHaveBeenCalledWith(second);
});
