import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import type { CustomerInfo } from 'react-native-purchases';

import { PLUS_PURCHASES_ENABLED } from '@/constants/app';
import { parsePlusStatus } from '@/lib/plus';
import { storePlans, type PlusPlan } from '@/lib/plus-store-plans';
import { supabase } from '@/lib/supabase';

const key = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const PURCHASES_AVAILABLE = Boolean(key?.startsWith('goog_') && Platform.OS === 'android'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && NativeModules.RNPurchases);
export const PLAY_SALES_CONFIGURED = PURCHASES_AVAILABLE && PLUS_PURCHASES_ENABLED;

export { storePlans, type PlusPlan } from '@/lib/plus-store-plans';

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
