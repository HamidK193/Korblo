import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PricingPhase } from 'react-native-purchases';

import { useLanguage } from '@/i18n/language';

import { Group, PrimaryButton, Row, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { TextKey, Translate } from '@/i18n/catalog';
import {
  confirmPlusWithServer, purchaseGateOpen, purchasePlus, PURCHASES_AVAILABLE,
  readPlusStore, restorePlus, storePhaseKind, type PlusPlan, type PlusStoreResult,
} from '@/lib/plus-purchases';
import { usePlus } from '@/state/plus-state';

type Operation = 'catalog' | 'purchase' | 'restore' | 'sync';
type Result = 'synced' | 'sandbox' | 'pending' | 'nothing' | 'error' | undefined;

const PERIOD_LABELS: Partial<Record<string, readonly [TextKey, TextKey]>> = {
  DAY: ['purchase.day', 'purchase.days'],
  WEEK: ['purchase.week', 'purchase.weeks'],
  MONTH: ['purchase.month', 'purchase.months'],
  YEAR: ['purchase.year', 'purchase.years'],
};

function phaseText(t: Translate, phase: PricingPhase, final: boolean): string {
  const period = phase.billingPeriod;
  const labels = PERIOD_LABELS[period.unit];
  const duration = labels ? t(labels[period.value === 1 ? 0 : 1], { count: period.value }) : period.iso8601;
  const kind = storePhaseKind(phase, final);
  if (kind === 'trial') return t('purchase.trial', { duration });
  const price = phase.price.formatted;
  if (kind === 'renewal') return t('purchase.renewal', { price, duration });
  const count = phase.billingCycleCount ?? 1;
  return count > 1 ? t('purchase.cycles', { count, price, duration }) : t('purchase.fixed', { price, duration });
}

export function PlusPurchase({ userId }: { userId?: string }) {
  // Schlüssel nach Konto: alte Ergebnisse und Einstellungen verschwinden auch beim Kontowechsel.
  return PURCHASES_AVAILABLE ? <PlayPurchase key={userId ?? 'guest'} userId={userId} /> : null;
}

function PlayPurchase({ userId }: { userId?: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { refresh, active, source } = usePlus();
  const [gate, setGate] = useState(false);
  const [plans, setPlans] = useState<PlusPlan[]>([]);
  const [selected, setSelected] = useState<PlusPlan>();
  const [operation, setOperation] = useState<Operation>();
  const [result, setResult] = useState<Result>();
  const [reload, setReload] = useState(0);
  const live = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    live.current = true;
    if (!userId) return () => { live.current = false; };
    let current = true;
    void purchaseGateOpen(userId).then(async (open) => {
      if (!current) return;
      const selling = open && !active;
      setGate(selling);
      setOperation('catalog');
      await readPlusStore(userId, selling)
        .then(({ plans: offers, existing }) => {
          if (!current) return;
          setPlans(offers);
          setSelected(undefined);
          if (existing === 'production' && source !== 'abo') setResult('pending');
          if (existing === 'sandbox') setResult('sandbox');
        })
        .catch(() => { if (current) setResult('error'); })
        .finally(() => { if (current) setOperation(undefined); });
    });
    return () => {
      current = false;
      live.current = false;
    };
  }, [active, reload, source, userId]);


  const sync = async (stored: PlusStoreResult) => {
    if (!userId) return;
    const status = await confirmPlusWithServer(userId);
    if (!live.current) return;
    await refresh();
    if (!live.current) return;
    if (stored === 'sandbox') setResult('sandbox');
    else if (status.active && status.source === 'abo') setResult('synced');
    else setResult(stored === 'none' ? 'nothing' : 'pending');
  };

  const run = (kind: 'purchase' | 'restore' | 'sync') => {
    if (!userId || busy.current) return;
    busy.current = true;
    setOperation(kind);
    let completed = kind === 'sync';
    let stored: PlusStoreResult = 'production';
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
      setResult(stored === 'sandbox' ? 'sandbox' : completed ? 'pending' : 'error');
    }).finally(() => {
      busy.current = false;
      if (live.current) setOperation(undefined);
    });
  };

  if (!userId) return <PrimaryButton label={t('purchase.signIn')} onPress={() => router.push('/konto')} />;

  const shownResult = active && source === 'abo' && result === 'pending' ? 'synced' : result;
  const canPurchase = gate && !active && shownResult !== 'pending' && result !== 'sandbox' && result !== 'synced';
  const notice = shownResult ? t(`purchase.${shownResult}`) : undefined;

  return (
    <View style={{ gap: Spacing.two }}>
      {canPurchase && plans.length ? (
        <Group title={t('purchase.plan')} accessibilityRole="radiogroup">
          {plans.map((plan) => (
            <Row key={plan.option.storeProductId} role="radio" state={{ checked: selected === plan, disabled: Boolean(operation) }}
              label={plan.period === 'year' ? t('purchase.yearly') : t('purchase.monthly')}
              subtitle={plan.option.pricingPhases.map((phase, index, phases) => phaseText(t, phase, index === phases.length - 1)).join(' · ')}
              onPress={() => setSelected(plan)} />
          ))}
        </Group>
      ) : null}
      {canPurchase && plans.length ? (
        <PrimaryButton label={t('purchase.subscribe')} disabled={!selected || Boolean(operation)} onPress={() => run('purchase')} />
      ) : null}
      {notice ? <AppText accessibilityLiveRegion="polite">{notice}</AppText> : null}
      {operation ? <AppText accessibilityLiveRegion="polite">{t('groups.checking')}</AppText> : null}
      {shownResult === 'pending' ? (
        <PrimaryButton label={t('purchase.checkAgain')} disabled={Boolean(operation)} onPress={() => run('sync')} />
      ) : null}
      {shownResult !== 'pending' ? (
        <SecondaryButton label={t('purchase.restore')} onPress={() => { if (!operation) run('restore'); }} />
      ) : null}
      {canPurchase && !plans.length && !operation ? (
        <SecondaryButton label={t('purchase.retryPlans')} onPress={() => setReload((count) => count + 1)} />
      ) : null}
      <AppText size={13} color={Colors.textSecondary}>{t('purchase.cancellation')}</AppText>
      <Row label={t('purchase.terms')} onPress={() => router.push('/einstellungen/dokument/nutzungsbedingungen')} />
      <Row label={t('purchase.privacy')} onPress={() => router.push('/einstellungen/dokument/datenschutz')} />
    </View>
  );
}
