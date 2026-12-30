import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerRootComponent } from 'expo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Purchases, { LOG_LEVEL, type CustomerInfo } from 'react-native-purchases';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { storePlans, type PlusPlan } from '../src/lib/plus-store-plans';

const appUserId = process.env.EXPO_PUBLIC_PLAY_SANDBOX_APP_USER_ID ?? '';
const androidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const productId = 'plus:monat';
const optionId = 'monat:test14';
const attemptKey = `korblo-play-sandbox-attempt:${appUserId}`;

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
  const info = await Purchases.getCustomerInfo();
  if (await Purchases.getAppUserID() !== appUserId || info.originalAppUserId !== appUserId) {
    throw new Error('sandbox customer mismatch');
  }
  return info;
}

async function prepare(): Promise<ProbeState> {
  if (Platform.OS !== 'android' || !/^korblo-play-sandbox-\d+$/.test(appUserId) || !androidKey?.startsWith('goog_')) {
    return { status: 'Die Konfiguration für den Play-Lizenztest fehlt.' };
  }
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

async function startCheckout(plan: PlusPlan): Promise<ProbeState> {
  const info = await checkedCustomer();
  if (await AsyncStorage.getItem(attemptKey) || info.allPurchasedProductIdentifiers.length || Object.keys(info.entitlements.active).length) {
    return { status: 'Ein Kaufversuch oder eine Berechtigung ist bereits vermerkt. Prüfe den Kunden in RevenueCat.', result: evidence(info) };
  }
  await AsyncStorage.setItem(attemptKey, 'opened');
  try {
    const { customerInfo, transaction } = await Purchases.purchaseSubscriptionOption(plan.option);
    const result = evidence(customerInfo, transaction?.transactionIdentifier);
    return {
      status: result.ok ? 'Google-Play-Testkauf bestätigt.' : 'Google Play hat den Vorgang beendet. Prüfe den Kunden in RevenueCat.',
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

function PlaySandbox() {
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

  useEffect(() => { run(prepare); }, [run]);

  const { plan, result } = state;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title} accessibilityRole="header">Korblo Plus · Play-Lizenztest</Text>
          <Text selectable testID="play-sandbox.customer">{appUserId}</Text>
          <Text accessibilityLiveRegion="polite">{state.status}</Text>
          {plan ? (
            <View style={styles.actions}>
              <Text>Bestätige erst, wenn im Play-Dialog die erwartete Probe und die ausdrücklich gekennzeichnete Testzahlung zu sehen sind.</Text>
              <Button title="Google-Play-Testdialog öffnen" testID="play-sandbox.open" disabled={working}
                onPress={() => run(() => startCheckout(plan))} />
            </View>
          ) : null}
          {result ? (
            <Text selectable style={styles.proof} testID="play-sandbox.result">{JSON.stringify(result, null, 2)}</Text>
          ) : null}
          <Button title="Store-Status prüfen" testID="play-sandbox.refresh" disabled={working} onPress={() => run(prepare)} />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 22, gap: 16 },
  title: { fontWeight: '700', fontSize: 24 },
  actions: { gap: 12 },
  proof: { backgroundColor: '#f0f3f5', padding: 12, fontFamily: 'monospace' },
});

registerRootComponent(PlaySandbox);
