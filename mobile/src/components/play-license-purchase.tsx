import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import type { CustomerInfo } from 'react-native-purchases';

import { AppText } from '@/components/ui';
import { PLAY_LICENSE_TEST_CONFIGURED } from '@/lib/play-license-test-config';
import { storePlans, type PlusPlan } from '@/lib/plus-store-plans';

const appUserId = process.env.EXPO_PUBLIC_PLAY_SANDBOX_APP_USER_ID ?? '';
const androidKey = process.env.EXPO_PUBLIC_PLAY_SANDBOX_ANDROID_KEY;
const productId = 'plus:monat';
const optionId = 'monat:test14';
const attemptKey = `korblo-play-sandbox-attempt:${appUserId}`;
type Authorize = () => Promise<boolean>;
const accessRequired = { status: 'Dieser Play-Lizenztest ist für dein Konto nicht freigeschaltet.' };

function nativePurchases(): typeof import('react-native-purchases') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-purchases') as typeof import('react-native-purchases');
}

function evidence(info: CustomerInfo, orderId?: string) {
  const plus = info.entitlements.active.plus;
  const product = plus?.productIdentifier ?? null;
  const basePlan = plus?.productPlanIdentifier ?? null;
  const active = plus?.isActive === true;
  const isSandbox = plus?.isSandbox ?? null;
  const store = plus?.store ?? null;
  const sameProduct = product === productId || (product === 'plus' && basePlan === 'monat');
  return {
    ok: info.originalAppUserId === appUserId && active && isSandbox === true && store === 'PLAY_STORE' && sameProduct,
    appUserId,
    requestedProduct: productId,
    requestedOption: optionId,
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
  plan?: PlusPlan;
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
  if (result.ok) return { status: 'Google-Play-Testkauf bestätigt.', result };
  if (await AsyncStorage.getItem(attemptKey) || info.allPurchasedProductIdentifiers.length || Object.keys(info.entitlements.active).length) {
    return { status: 'Ein Kaufversuch oder eine Berechtigung ist bereits vermerkt. Prüfe den Kunden in RevenueCat.', result };
  }
  const packages = (await Purchases.getOfferings()).all.standard?.availablePackages ?? [];
  const options = packages.flatMap(({ product }) => product.subscriptionOptions ?? []);
  const plan = storePlans(options).find(({ option, hasTrial }) =>
    hasTrial && option.storeProductId === productId && option.id === optionId);
  const renewal = plan?.option.pricingPhases.at(-1)?.price;
  if (!plan || renewal?.currencyCode !== 'EUR' || renewal.amountMicros !== 990000) {
    return { status: 'Das erwartete Monatsangebot mit 14 Tagen Probe und danach 0,99 € ist für dieses Play-Konto nicht verfügbar.' };
  }
  return { status: `14 Tage Probe. Danach ${plan.price} pro Monat im regulären Tarif.`, plan };
}

async function startCheckout(plan: PlusPlan, authorize?: Authorize): Promise<ProbeState> {
  const info = await checkedCustomer();
  if (await AsyncStorage.getItem(attemptKey) || info.allPurchasedProductIdentifiers.length || Object.keys(info.entitlements.active).length) {
    return { status: 'Ein Kaufversuch oder eine Berechtigung ist bereits vermerkt. Prüfe den Kunden in RevenueCat.', result: evidence(info) };
  }
  if (authorize && !(await authorize())) return accessRequired;
  const { default: Purchases } = nativePurchases();
  await AsyncStorage.setItem(attemptKey, 'opened');
  try {
    const { customerInfo, transaction } = await Purchases.purchaseSubscriptionOption(plan.option);
    const result = evidence(customerInfo, transaction?.transactionIdentifier);
    return {
      status: result.ok ? 'Google-Play-Testkauf bestätigt.' : result.isSandbox === false
        ? 'Google Play meldet einen echten Kauf. Prüfe das Abo im Play Store.'
        : 'Google Play hat den Vorgang beendet. Prüfe den Kunden in RevenueCat.',
      result,
    };
  } catch (error) {
    if ((error as { userCancelled?: boolean } | null)?.userCancelled === true) {
      await AsyncStorage.removeItem(attemptKey);
      return { status: 'Der Play-Dialog wurde abgebrochen.', plan };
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

  const { plan, result } = state;
  return (
    <View style={styles.content}>
      <AppText size={23} weight="bold" accessibilityRole="header">Korblo Plus · Play-Lizenztest</AppText>
      <Text selectable testID="play-sandbox.customer">{appUserId}</Text>
      <AppText accessibilityLiveRegion="polite">{state.status}</AppText>
      {plan ? (
        <View style={styles.actions}>
          <AppText>Prüfe im Google-Play-Dialog das Konto und bestätige ausschließlich die ausdrücklich gekennzeichnete Testzahlung mit Testkarte.</AppText>
          <Button title={`Play-Testkauf · danach ${plan.price}/Monat`} testID="play-sandbox.open" disabled={working}
            onPress={() => run(() => startCheckout(plan, authorize))} />
        </View>
      ) : null}
      {result ? (
        <Text selectable style={styles.proof} testID="play-sandbox.result">{JSON.stringify(result, null, 2)}</Text>
      ) : null}
      <Button title="Store-Status prüfen" testID="play-sandbox.refresh" disabled={working} onPress={refresh} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  actions: { gap: 12 },
  proof: { backgroundColor: '#f0f3f5', padding: 12, fontFamily: 'monospace' },
});
