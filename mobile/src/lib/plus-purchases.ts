import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import type { CustomerInfo, SubscriptionOption } from 'react-native-purchases';

import { PLUS_PURCHASES_ENABLED } from '@/constants/app';
import { parsePlusStatus } from '@/lib/plus';
import { supabase } from '@/lib/supabase';

const key = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const PURCHASES_AVAILABLE = Boolean(key?.startsWith('goog_') && Platform.OS === 'android'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && NativeModules.RNPurchases);
export const PLAY_SALES_CONFIGURED = PURCHASES_AVAILABLE && PLUS_PURCHASES_ENABLED;

export type PlusPlan = {
  option: SubscriptionOption;
  period: 'month' | 'year';
  price: string;
  hasTrial: boolean;
};
export type PlusStoreResult = 'sandbox' | 'production' | 'none';

// Kauf, Restore, Angebotsabfrage und Abmeldung teilen eine Warteschlange: Ein Kontowechsel
// darf niemals die ID unter einem noch offenen Google-Play-Dialog austauschen.
let queue: Promise<unknown> = Promise.resolve();
let configured = false;
function serial<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => undefined);
  return result;
}

export async function assertPurchaseAccount(userId: string, verify = false) {
  if (!supabase || !UUID.test(userId)) throw new Error('purchase account unavailable');
  const canonical = userId.toLowerCase();
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session || session.user.is_anonymous || session.user.id.toLowerCase() !== canonical) {
    throw new Error('purchase account changed');
  }
  if (verify) {
    const { data, error: authError } = await supabase.auth.getUser(session.access_token);
    if (authError || !data.user || data.user.is_anonymous || data.user.id.toLowerCase() !== canonical) {
      throw new Error('purchase account unverified');
    }
    await assertPurchaseAccount(canonical);
  }
  return session;
}

export async function purchaseGateOpen(userId: string): Promise<boolean> {
  if (!PLAY_SALES_CONFIGURED || !supabase) return false;
  try {
    const session = await assertPurchaseAccount(userId);
    const authorization = `Bearer ${session.access_token}`;
    const [gate, access] = await Promise.all([
      supabase.rpc('plus_purchase_enabled').setHeader('Authorization', authorization),
      supabase.rpc('my_plus').setHeader('Authorization', authorization),
    ]);
    await assertPurchaseAccount(userId);
    return !gate.error && gate.data === true && !access.error && access.data?.active === false;
  } catch {
    return false;
  }
}

async function withStore<T>(
  userId: string,
  work: (sdk: typeof import('react-native-purchases')['default']) => Promise<T>,
  newSale = false,
): Promise<T> {
  return serial(async () => {
    if (!PURCHASES_AVAILABLE || !key || (newSale && !(await purchaseGateOpen(userId)))) {
      throw new Error('purchases unavailable');
    }
    const canonical = userId.toLowerCase();
    await assertPurchaseAccount(canonical, true);
    // Expo Go und Vorschau laden das Modul nie, auch wenn ein öffentlicher Key vorhanden ist.
    const { default: sdk, LOG_LEVEL } = nativePurchases();
    if (!configured) {
      await sdk.setLogLevel(LOG_LEVEL.ERROR);
      await assertPurchaseAccount(canonical);
      if (!(await sdk.isConfigured())) sdk.configure({ apiKey: key, appUserID: canonical });
      configured = true;
    }
    if (await sdk.getAppUserID() !== canonical) await sdk.logIn(canonical);
    if (await sdk.getAppUserID() !== canonical) throw new Error('store account changed');
    await assertPurchaseAccount(canonical);
    const result = await work(sdk);
    await assertPurchaseAccount(canonical);
    return result;
  });
}

/** Abmeldung nach bestehenden Store-Vorgängen. Anonyme SDK-IDs erhalten keinen Kaufpfad. */
export function releasePurchaseAccount() {
  if (!PURCHASES_AVAILABLE) return;
  void serial(async () => {
    if (!configured) return;
    const { default: sdk } = nativePurchases();
    if (!(await sdk.isAnonymous())) await sdk.logOut();
  }).catch(() => undefined);
}

function nativePurchases(): typeof import('react-native-purchases') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-purchases') as typeof import('react-native-purchases');
}

function storeResult(info: CustomerInfo): PlusStoreResult {
  const plus = info.entitlements.active.plus;
  return plus?.isActive ? (plus.isSandbox ? 'sandbox' : 'production') : 'none';
}

const STORE_PLANS = {
  month: { id: 'monat', billingPeriod: 'P1M' },
  year: { id: 'jahr', billingPeriod: 'P1Y' },
} as const;
// RevenueCat RECURRENCE_MODE values. Keep the native SDK unloaded in previews.
const INFINITE_RECURRING = 1;
const NON_RECURRING = 3;

export function storePlans(options: readonly SubscriptionOption[]): PlusPlan[] {
  return (['month', 'year'] as const).flatMap((period): PlusPlan[] => {
    const basePlan = STORE_PLANS[period];
    const valid = options.flatMap((option): PlusPlan[] => {
      const renewal = option.pricingPhases.at(-1);
      if (option.storeProductId !== `plus:${basePlan.id}` || option.isPrepaid || option.installmentsInfo
        || renewal?.recurrenceMode !== INFINITE_RECURRING || renewal.billingPeriod?.iso8601 !== basePlan.billingPeriod
        || !renewal.price.formatted.trim() || !Number.isFinite(renewal.price.amountMicros)
        || renewal.price.amountMicros <= 0) return [];

      const hasTrial = !option.isBasePlan;
      if (hasTrial) {
        const [trial] = option.pricingPhases;
        // Play muss test14 als Neukundenangebot prüfen. Eine zusätzliche Preisstufe wäre ein anderes Angebot.
        if (option.id !== `${basePlan.id}:test14` || option.tags.some((tag) => tag === 'rc-ignore-offer' || tag === 'rc-customer-center')
          || option.pricingPhases.length !== 2 || (trial.offerPaymentMode !== 'FREE_TRIAL' && trial.recurrenceMode !== NON_RECURRING)
          || trial.price.amountMicros !== 0 || (trial.billingCycleCount ?? 1) !== 1
          || !['P14D', 'P2W'].includes(trial.billingPeriod?.iso8601 ?? '')) return [];
      } else if (option.pricingPhases.length !== 1) {
        return [];
      }
      return [{ option, period, price: renewal.price.formatted, hasTrial }];
    });
    const plan = valid.find(({ hasTrial }) => hasTrial) ?? valid[0];
    return plan ? [plan] : [];
  });
}

export function readPlusStore(userId: string, includeOffers: boolean) {
  return withStore(userId, async (sdk) => {
    const info = await sdk.getCustomerInfo();
    const offering = includeOffers ? (await sdk.getOfferings()).all.standard : undefined;
    const plans = storePlans(offering?.availablePackages.flatMap(({ product }) => product.subscriptionOptions ?? []) ?? []);
    return { plans, existing: storeResult(info) };
  });
}

export async function purchasePlus(userId: string, plan: PlusPlan): Promise<PlusStoreResult> {
  return withStore(userId, async (sdk) => storeResult((await sdk.purchaseSubscriptionOption(plan.option)).customerInfo), true);
}

export async function restorePlus(userId: string): Promise<PlusStoreResult> {
  return withStore(userId, async (sdk) => storeResult(await sdk.restorePurchases()));
}

export async function confirmPlusWithServer(userId: string) {
  const session = await assertPurchaseAccount(userId, true);
  if (!supabase) throw new Error('purchase account unavailable');
  const { data, error } = await supabase.functions.invoke('plus-refresh', {
    body: {},
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  await assertPurchaseAccount(userId);
  if (error) throw error;
  return parsePlusStatus(data);
}
