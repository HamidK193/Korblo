import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import type { CustomerInfo, PricingPhase, SubscriptionOption } from 'react-native-purchases';

import { parsePlusStatus } from '@/lib/plus';
import { supabase } from '@/lib/supabase';

const key = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const enabled = process.env.EXPO_PUBLIC_PLUS_PURCHASES_ENABLED === 'true';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const PURCHASES_AVAILABLE = Boolean(key?.startsWith('goog_') && Platform.OS === 'android'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && NativeModules.RNPurchases);

export type PlusPlan = { option: SubscriptionOption; period: 'month' | 'year' };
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
  if (!enabled || !PURCHASES_AVAILABLE || !supabase) return false;
  try {
    const session = await assertPurchaseAccount(userId);
    const { data, error } = await supabase.rpc('plus_purchase_enabled')
      .setHeader('Authorization', `Bearer ${session.access_token}`);
    await assertPurchaseAccount(userId);
    return !error && data === true;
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

const STORE_PRODUCTS = { month: 'plus:monat', year: 'plus:jahr' } as const;

export function storePlans(options: readonly SubscriptionOption[], offerIds: Partial<Record<PlusPlan['period'], string>> = {}): PlusPlan[] {
  return (['month', 'year'] as const).flatMap((period): PlusPlan[] => {
    const productId = STORE_PRODUCTS[period];
    const valid = options.filter((option) => option.storeProductId === productId
      && !option.isPrepaid && !option.installmentsInfo
      && option.billingPeriod?.iso8601 === (period === 'month' ? 'P1M' : 'P1Y')
      && option.pricingPhases.length > 0 && option.pricingPhases.every((phase) =>
        phase.price.formatted && phase.billingPeriod.iso8601 && Number.isFinite(phase.price.amountMicros)));
    const offerId = offerIds[period];
    const option = (offerId ? valid.find((entry) => entry.id === offerId && !entry.isBasePlan) : undefined)
      ?? valid.find((entry) => entry.isBasePlan);
    return option ? [{ option, period }] : [];
  });
}

export function readPlusStore(userId: string, includeOffers: boolean) {
  return withStore(userId, async (sdk) => {
    const info = await sdk.getCustomerInfo();
    const offering = includeOffers ? (await sdk.getOfferings()).all.standard : undefined;
    const plans = storePlans(offering?.availablePackages.flatMap(({ product }) => product.subscriptionOptions ?? []) ?? [], {
      month: process.env.EXPO_PUBLIC_PLUS_MONTH_OFFER_ID,
      year: process.env.EXPO_PUBLIC_PLUS_YEAR_OFFER_ID,
    });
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

export function storePhaseKind(phase: PricingPhase, final: boolean): 'trial' | 'intro' | 'renewal' {
  return phase.price.amountMicros === 0 && !final ? 'trial' : final ? 'renewal' : 'intro';
}
