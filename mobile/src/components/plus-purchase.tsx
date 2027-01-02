import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { PlusAction, PlusCheckout, PlusTextAction } from '@/components/plus-checkout';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import {
  confirmPlusWithServer, PLAY_SALES_CONFIGURED, purchaseGateOpen, purchasePlus, PURCHASES_AVAILABLE,
  readPlusStore, restorePlus, type PlusPlan, type PlusStoreResult,
} from '@/lib/plus-purchases';
import { planKey, selectedPlusPlan } from '@/lib/plus-paywall';
import { usePlus } from '@/state/plus-state';

type Operation = 'purchase' | 'restore' | 'sync';
type Result = 'synced' | 'sandbox' | 'pending' | 'restorePending' | 'nothing' | 'error' | undefined;

const PLAY_SUBSCRIPTIONS = 'https://play.google.com/store/account/subscriptions?sku=plus&package=de.korblo.app';

type PurchaseProps = { userId?: string; onLater?: () => void; overview?: ReactNode; openPhase?: boolean };

export function PlusPurchase({ userId, onLater, overview, openPhase }: PurchaseProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const { active } = usePlus();
  // Schlüssel nach Konto: alte Ergebnisse und Einstellungen verschwinden auch beim Kontowechsel.
  if (PURCHASES_AVAILABLE && userId) return <PlayPurchase key={userId} userId={userId} onLater={onLater} overview={overview} />;
  const signIn = !userId && (openPhase || PLAY_SALES_CONFIGURED);
  return (
    <View style={{ gap: Spacing.two }}>
      {overview}
      {signIn ? <PlusAction label={t(openPhase ? 'plus.signIn' : 'purchase.signIn')} onPress={() => router.push('/konto')} /> : null}
      {!signIn && !active ? <PurchaseHint>{t('purchase.unavailable')}</PurchaseHint> : null}
      {signIn && onLater ? <PlusTextAction label={t('purchase.later')} onPress={onLater} /> : null}
      <PlusPolicyLinks />
    </View>
  );
}

function PurchaseHint({ children }: { children: string }) {
  return <AppText size={14} color={Colors.textSecondary} maxFontSizeMultiplier={0} accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{children}</AppText>;
}

export function PlusPolicyLinks({ manage }: { manage?: () => void }) {
  const { t } = useLanguage();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Spacing.two }}>
      {manage ? <PlusTextAction label={t('purchase.manage')} link onPress={manage} /> : null}
      <PlusTextAction label={t('purchase.terms')} link onPress={() => router.push('/einstellungen/dokument/nutzungsbedingungen')} />
      <PlusTextAction label={t('purchase.privacy')} link onPress={() => router.push('/einstellungen/dokument/datenschutz')} />
    </View>
  );
}

function PlayPurchase({ userId, onLater, overview }: PurchaseProps & { userId: string }) {
  const { t } = useLanguage();
  const { refresh, active, source } = usePlus();
  const [catalog, setCatalog] = useState<{ query: object; selling: boolean; plans: PlusPlan[] }>();
  const [selectedKey, setSelectedKey] = useState<string>();
  const [running, setRunning] = useState<Operation>();
  const [result, setResult] = useState<Result>();
  const [reload, setReload] = useState(0);
  const live = useRef(false);
  const busy = useRef(false);
  const query = useMemo(() => ({ active, source, reload }), [active, source, reload]);
  const currentCatalog = catalog?.query === query ? catalog : undefined;
  const operation = running ?? (currentCatalog ? undefined : 'catalog');
  const plans = currentCatalog?.plans ?? [];

  useEffect(() => {
    live.current = true;
    let current = true;
    void purchaseGateOpen(userId).then(async (open) => {
      if (!current) return;
      const selling = open && !query.active;
      const store = await readPlusStore(userId, selling).catch(() => undefined);
      if (!current) return;
      setCatalog({ query, selling, plans: store?.plans ?? [] });
      setResult((previous) => {
        if (previous === 'pending' || previous === 'restorePending' || previous === 'sandbox' || previous === 'synced') return previous;
        if (!store) return 'error';
        if (store.existing === 'production' && query.source !== 'abo') return 'pending';
        if (store.existing === 'sandbox') return 'sandbox';
        return previous === 'error' ? undefined : previous;
      });
    });
    return () => {
      current = false;
      live.current = false;
    };
  }, [query, userId]);

  const pending = result === 'pending' || result === 'restorePending';
  const confirmed = active && source === 'abo';
  const shownResult = confirmed && pending ? 'synced' : result;
  const canPurchase = currentCatalog?.selling && !active && !pending && result !== 'sandbox' && result !== 'synced';
  const selected = canPurchase ? selectedPlusPlan(plans, selectedKey) : undefined;

  const sync = async (stored: PlusStoreResult) => {
    const status = await confirmPlusWithServer(userId);
    if (!live.current) return;
    await refresh();
    if (!live.current) return;
    if (stored === 'sandbox') setResult('sandbox');
    else if (status.active && status.source === 'abo') setResult('synced');
    else setResult(stored === 'none' ? 'nothing' : 'pending');
  };

  const run = (kind: Operation) => {
    if (busy.current || operation || (kind === 'purchase' && !selected)) return;
    busy.current = true;
    setRunning(kind);
    let completed = kind === 'sync';
    let stored: PlusStoreResult = result === 'restorePending' ? 'none' : 'production';
    const action = async () => {
      if (kind !== 'sync') {
        if (kind === 'purchase') {
          if (!selected) return;
          stored = await purchasePlus(userId, selected);
        } else {
          stored = await restorePlus(userId);
        }
        completed = true;
        if (!live.current) return;
        if (kind === 'purchase' && stored === 'none') stored = 'production';
        // Der Kauf war erfolgreich. Eine Server-Störung darf den Kaufknopf nicht reaktivieren.
        setResult(stored === 'sandbox' ? 'sandbox' : stored === 'production' ? 'pending' : 'nothing');
      }
      await sync(stored);
    };
    void action().catch((error: unknown) => {
      if (!live.current || (error as { userCancelled?: boolean } | null)?.userCancelled) return;
      if (!completed) setResult('error');
      else if (stored === 'sandbox') setResult('sandbox');
      else setResult(stored === 'none' ? 'restorePending' : 'pending');
    }).finally(() => {
      busy.current = false;
      if (live.current) setRunning(undefined);
    });
  };

  return (
    <View style={{ gap: Spacing.two }}>
      {selected ? <PlusCheckout plans={plans} selected={selected} disabled={Boolean(operation)} onSelect={(plan) => setSelectedKey(planKey(plan))} onPurchase={() => run('purchase')} /> : overview}
      {shownResult ? <PurchaseHint>{t(`purchase.${shownResult}`)}</PurchaseHint> : null}
      {operation ? <PurchaseHint>{t('groups.checking')}</PurchaseHint> : null}
      {!active && !selected && !operation && !shownResult ? <PurchaseHint>{t('purchase.unavailable')}</PurchaseHint> : null}
      {pending && !confirmed ? (
        <PlusAction label={t('purchase.checkAgain')} disabled={Boolean(operation)} onPress={() => run('sync')} />
      ) : null}
      {selected && onLater ? <PlusTextAction label={t('purchase.later')} onPress={onLater} /> : null}
      {!pending || confirmed ? (
        <PlusTextAction label={t('purchase.restore')} disabled={Boolean(operation)} onPress={() => run('restore')} />
      ) : null}
      {canPurchase && !plans.length && !operation ? (
        <PlusTextAction label={t('purchase.retryPlans')} onPress={() => setReload((count) => count + 1)} />
      ) : null}
      <PlusPolicyLinks manage={() => {
        void Linking.openURL(PLAY_SUBSCRIPTIONS).catch(() => Alert.alert(t('purchase.manage'), t('purchase.cancellation')));
      }} />
    </View>
  );
}
