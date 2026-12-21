import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PricingPhase } from 'react-native-purchases';

import { Group, PrimaryButton, Row, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import {
  confirmPlusWithServer, purchaseGateOpen, purchasePlus, PURCHASES_AVAILABLE,
  readPlusStore, restorePlus, storePhaseKind, type PlusPlan, type PlusStoreResult,
} from '@/lib/plus-purchases';
import { usePlus } from '@/state/plus-state';

type Operation = 'catalog' | 'purchase' | 'restore' | 'sync';
type Result = 'synced' | 'sandbox' | 'pending' | 'nothing' | 'error' | undefined;

function phaseText(phase: PricingPhase, final: boolean): string {
  const period = phase.billingPeriod;
  const unit = { DAY: ['Tag', 'Tage'], WEEK: ['Woche', 'Wochen'], MONTH: ['Monat', 'Monate'], YEAR: ['Jahr', 'Jahre'] }[period.unit as 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'];
  const duration = unit ? `${period.value} ${unit[period.value === 1 ? 0 : 1]}` : period.iso8601;
  const kind = storePhaseKind(phase, final);
  if (kind === 'trial') return `${duration} kostenlos`;
  if (kind === 'renewal') return `${phase.price.formatted} je ${duration}, automatische Verlängerung`;
  const count = phase.billingCycleCount ?? 1;
  return count > 1
    ? `${count} × ${phase.price.formatted} je ${duration}`
    : `${phase.price.formatted} für ${duration}`;
}

export function PlusPurchase({ userId }: { userId?: string }) {
  // Schlüssel nach Konto: alte Ergebnisse und Einstellungen verschwinden auch beim Kontowechsel.
  return PURCHASES_AVAILABLE ? <PlayPurchase key={userId ?? 'guest'} userId={userId} /> : null;
}

function PlayPurchase({ userId }: { userId?: string }) {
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

  if (!userId) return <PrimaryButton label="Für Abo-Verwaltung anmelden" onPress={() => router.push('/konto')} />;

  const shownResult = active && source === 'abo' && result === 'pending' ? 'synced' : result;
  const canPurchase = gate && !active && shownResult !== 'pending' && result !== 'sandbox' && result !== 'synced';
  const notice = shownResult && {
    synced: 'Dein Abo wurde für dieses Konto bestätigt.',
    sandbox: 'Testkauf im Store erkannt. Er schaltet kein Produktionsabo frei.',
    pending: 'Der Store-Vorgang ist abgeschlossen. Die Bestätigung für dein Konto steht noch aus.',
    nothing: 'Für dieses Konto wurde kein wiederherstellbares Abo gefunden.',
    error: 'Der Vorgang ist gerade nicht möglich. Versuch es noch einmal.',
  }[shownResult];

  return (
    <View style={{ gap: Spacing.two }}>
      {canPurchase && plans.length ? (
        <Group title="Tarif" accessibilityRole="radiogroup">
          {plans.map((plan) => (
            <Row key={plan.option.storeProductId} role="radio" state={{ checked: selected === plan, disabled: Boolean(operation) }}
              label={plan.period === 'year' ? 'Jährlich' : 'Monatlich'}
              subtitle={plan.option.pricingPhases.map((phase, index, phases) => phaseText(phase, index === phases.length - 1)).join(' · ')}
              onPress={() => setSelected(plan)} />
          ))}
        </Group>
      ) : null}
      {canPurchase && plans.length ? (
        <PrimaryButton label="Mit Google Play abonnieren" disabled={!selected || Boolean(operation)} onPress={() => run('purchase')} />
      ) : null}
      {notice ? <AppText accessibilityLiveRegion="polite">{notice}</AppText> : null}
      {operation ? <AppText accessibilityLiveRegion="polite">Wird geprüft …</AppText> : null}
      {shownResult === 'pending' ? (
        <PrimaryButton label="Bestätigung erneut prüfen" disabled={Boolean(operation)} onPress={() => run('sync')} />
      ) : null}
      {shownResult !== 'pending' ? (
        <SecondaryButton label="Käufe wiederherstellen" onPress={() => { if (!operation) run('restore'); }} />
      ) : null}
      {canPurchase && !plans.length && !operation ? (
        <SecondaryButton label="Tarife erneut laden" onPress={() => setReload((count) => count + 1)} />
      ) : null}
      <AppText size={13} color={Colors.textSecondary}>Jederzeit in den Einstellungen von Google Play kündbar.</AppText>
      <Row label="Nutzungsbedingungen" onPress={() => router.push('/einstellungen/dokument/nutzungsbedingungen')} />
      <Row label="Datenschutz" onPress={() => router.push('/einstellungen/dokument/datenschutz')} />
    </View>
  );
}
