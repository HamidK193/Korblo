import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import type { CustomerInfo } from 'react-native-purchases';

import { AppText } from '@/components/ui';
import { PLAY_LICENSE_TEST_CONFIGURED, sandboxAppUserId as appUserId, sandboxSdkKey as androidKey } from '@/lib/play-license-test-config';
import { storePlans, type PlusPlan } from '@/lib/plus-store-plans';

const renewalMicros = { month: 990000, year: 9990000 };
const attemptKey = `korblo-play-sandbox-attempt:${appUserId}`;
type Authorize = () => Promise<boolean>;
const accessRequired = { status: 'Dieser Play-Lizenztest ist für dein Konto nicht freigeschaltet.' };

function nativePurchases(): typeof import('react-native-purchases') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-purchases') as typeof import('react-native-purchases');
}

function evidence(info: CustomerInfo, requestedProduct?: string, orderId?: string, requestedOption?: string) {
  const plus = info.entitlements.active.plus;
  const product = plus?.productIdentifier ?? null;
  const basePlan = plus?.productPlanIdentifier ?? null;
  const active = plus?.isActive === true;
  const isSandbox = plus?.isSandbox ?? null;
  const store = plus?.store ?? null;
  const verifiedPlan = ['monat', 'jahr'].find((id) =>
    (product === `plus:${id}` && (!basePlan || basePlan === id)) || (product === 'plus' && basePlan === id));
  const productId = verifiedPlan ? `plus:${verifiedPlan}` : null;
  const sameProduct = !!productId && (!requestedProduct || productId === requestedProduct);
  return {
    ok: info.originalAppUserId === appUserId && plus?.identifier === 'plus'
      && active && isSandbox === true && store === 'PLAY_STORE' && sameProduct,
    appUserId,
    productId,
    requestedProduct: requestedProduct ?? null,
    requestedOption: requestedOption ?? null,
    entitlement: plus?.identifier ?? null,
    active,
    isSandbox,
    store,
    product,
    basePlan,
    periodType: plus?.periodType ?? null,
    orderId: orderId && /^GPA\.[\d.-]+$/.test(orderId) ? orderId : null,
    purchasedAt: plus?.originalPurchaseDate ?? null,
  };
}

type ProbeState = {
  status: string;
  plans?: PlusPlan[];
  canRestore?: boolean;
  result?: ReturnType<typeof evidence>;
};

async function checkedCustomer(): Promise<CustomerInfo> {
  const { default: Purchases } = nativePurchases();
  const info = await Purchases.getCustomerInfo();
  if (await Purchases.getAppUserID() !== appUserId || info.originalAppUserId !== appUserId) {
    throw new Error('sandbox customer mismatch');
  }
  return info;
}

async function prepare(authorize?: Authorize): Promise<ProbeState> {
  if (!PLAY_LICENSE_TEST_CONFIGURED || !androidKey) {
    return { status: 'Die Konfiguration für den Play-Lizenztest fehlt.' };
  }
  if (authorize && !(await authorize())) return accessRequired;
  const { default: Purchases, LOG_LEVEL } = nativePurchases();
  if (!(await Purchases.isConfigured())) {
    await Purchases.setLogLevel(LOG_LEVEL.ERROR);
    Purchases.configure({ apiKey: androidKey, appUserID: appUserId });
  }
  await Purchases.invalidateCustomerInfoCache();
  const info = await checkedCustomer();
  const result = evidence(info);
  if (result.ok) return { status: 'Google-Play-Testkauf bestätigt.', result, canRestore: true };
  const canRestore = !Object.keys(info.entitlements.active).length;
  if (await AsyncStorage.getItem(attemptKey) || info.allPurchasedProductIdentifiers.length || Object.keys(info.entitlements.active).length) {
    return { status: 'Ein Kaufversuch oder eine Berechtigung ist bereits vermerkt. Prüfe den Kunden in RevenueCat.', result, canRestore };
  }
  const offerings = await Purchases.getOfferings().catch(() => null);
  if (!offerings) return { status: 'Die Play-Angebote konnten nicht geladen werden.', canRestore };
  const packages = offerings.all.standard?.availablePackages ?? [];
  const options = packages.flatMap(({ product }) => product.subscriptionOptions ?? []);
  const plans = storePlans(options).filter(({ option, hasTrial, period }) => {
    const renewal = option.pricingPhases.at(-1)?.price;
    return (period === 'month' || !!authorize) && hasTrial
      && renewal?.currencyCode === 'EUR' && renewal.amountMicros === renewalMicros[period];
  });
  return plans.length
    ? { status: '14 Tage Probe. Danach gilt der angezeigte reguläre Tarif.', plans, canRestore }
    : { status: 'Für dieses Play-Konto ist kein passendes Angebot mit 14 Tagen Probe verfügbar.', canRestore };
}

async function restoreTestPurchase(authorize: Authorize, productId?: string): Promise<ProbeState> {
  if (!(await authorize())) return accessRequired;
  const { default: Purchases } = nativePurchases();
  await Purchases.invalidateCustomerInfoCache();
  const info = await checkedCustomer();
  const prior = evidence(info, productId);
  if (Object.keys(info.entitlements.active).length && !prior.ok) {
    return { status: 'Die vorhandene Berechtigung passt nicht zum Play-Lizenztest.', result: prior };
  }
  if (!(await authorize()) || await Purchases.getAppUserID() !== appUserId) return accessRequired;
  const restored = await Purchases.restorePurchases();
  if (!(await authorize()) || await Purchases.getAppUserID() !== appUserId) return accessRequired;
  const result = evidence(restored, productId ?? prior.productId ?? undefined);
  return {
    status: result.ok ? 'Google-Play-Testkauf wiederhergestellt.' : 'Wiederherstellung nicht bestätigt.',
    result, canRestore: result.ok,
  };
}

async function startCheckout(plan: PlusPlan, authorize?: Authorize): Promise<ProbeState> {
  const info = await checkedCustomer();
  if (await AsyncStorage.getItem(attemptKey) || info.allPurchasedProductIdentifiers.length || Object.keys(info.entitlements.active).length) {
    return { status: 'Ein Kaufversuch oder eine Berechtigung ist bereits vermerkt. Prüfe den Kunden in RevenueCat.', result: evidence(info) };
  }
  const { default: Purchases } = nativePurchases();
  if (authorize && (!(await authorize()) || await Purchases.getAppUserID() !== appUserId)) return accessRequired;
  await AsyncStorage.setItem(attemptKey, 'opened');
  try {
    const { customerInfo, transaction } = await Purchases.purchaseSubscriptionOption(plan.option);
    if (authorize && (!(await authorize()) || await Purchases.getAppUserID() !== appUserId)) return accessRequired;
    const result = evidence(customerInfo, plan.option.storeProductId, transaction?.transactionIdentifier, plan.option.id);
    return {
      status: result.ok ? 'Google-Play-Testkauf bestätigt.' : result.isSandbox === false
        ? 'Google Play meldet einen echten Kauf. Prüfe das Abo im Play Store.'
        : 'Google Play hat den Vorgang beendet. Prüfe den Kunden in RevenueCat.',
      result, canRestore: result.ok,
    };
  } catch (error) {
    if ((error as { userCancelled?: boolean } | null)?.userCancelled === true) {
      await AsyncStorage.removeItem(attemptKey);
      return { status: 'Der Play-Dialog wurde abgebrochen.', plans: [plan], canRestore: true };
    }
    return { status: 'Der Kaufstatus ist offen. Prüfe die Berechtigung oder den Kunden in RevenueCat.' };
  }
}

export function PlayLicensePurchase({ authorize }: { authorize?: Authorize }) {
  const inFlight = useRef(false);
  const [working, setWorking] = useState(false);
  const [state, setState] = useState<ProbeState>({ status: 'Play-Angebot wird geladen …' });

  const run = useCallback((operation: () => Promise<ProbeState>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    void operation().then(setState).catch(() => {
      setState({ status: 'Der Store-Abruf ist fehlgeschlagen. Prüfe Play und RevenueCat.' });
    }).finally(() => {
      inFlight.current = false;
      setWorking(false);
    });
  }, []);

  const refresh = useCallback(() => run(() => prepare(authorize)), [authorize, run]);
  useEffect(refresh, [refresh]);

  const { plans, result } = state;
  return (
    <View style={styles.content}>
      <AppText size={23} weight="bold" accessibilityRole="header">Korblo Plus · Play-Lizenztest</AppText>
      <AppText selectable testID="play-sandbox.customer">{appUserId}</AppText>
      <AppText accessibilityLiveRegion="polite">{state.status}</AppText>
      {plans ? (
        <View style={styles.actions}>
          <AppText>Prüfe im Google-Play-Dialog das Konto und bestätige ausschließlich die ausdrücklich gekennzeichnete Testzahlung mit Testkarte.</AppText>
          {plans.map((plan) => (
            <Button key={plan.period} title={`Play-Testkauf · danach ${plan.price}/${plan.period === 'month' ? 'Monat' : 'Jahr'}`}
              testID={plan.period === 'month' ? 'play-sandbox.open' : 'play-sandbox.open-year'} disabled={working}
              onPress={() => run(() => startCheckout(plan, authorize))} />
          ))}
        </View>
      ) : null}
      {result ? (
        <Text selectable style={styles.proof} testID="play-sandbox.result">{JSON.stringify(result, null, 2)}</Text>
      ) : null}
      {state.canRestore && authorize ? (
        <Button title="Testkauf wiederherstellen" testID="play-sandbox.restore" disabled={working}
          onPress={() => run(() => restoreTestPurchase(authorize, result?.productId ?? undefined))} />
      ) : null}
      <Button title="Store-Status prüfen" testID="play-sandbox.refresh" disabled={working} onPress={refresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  actions: { gap: 12 },
  proof: { backgroundColor: '#f0f3f5', color: '#231833', padding: 12, fontFamily: 'monospace' },
});
