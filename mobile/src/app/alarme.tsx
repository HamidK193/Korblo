import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { AlertStatus, PAUSED_TEXT } from '@/components/price-alert-status';
import { Page, PrimaryButton, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Icon, ObservedDate, Pill } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { loadBasicSummaries } from '@/lib/basics';
import { ALERT_ERROR_TEXT, alertErrorText, FREE_PRICE_ALERTS, isBasicAlertItem, referenceSuffix, type PriceAlert } from '@/lib/price-alerts';
import { formatEuro } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';
import { usePriceAlerts } from '@/state/price-alerts-state';

// Bezugsmengen der Basics-Typen („je 250 g“) für die Preise je Bezugsmenge.
function useReferenceSuffixes(alerts: PriceAlert[]): (itemId: string) => string {
  const [suffixes, setSuffixes] = useState<Record<string, string>>({});
  const needed = alerts.some((alert) => isBasicAlertItem(alert.itemId));
  useEffect(() => {
    if (!needed) return;
    const controller = new AbortController();
    void loadBasicSummaries(controller.signal).then((summaries) => {
      if (controller.signal.aborted) return;
      setSuffixes(Object.fromEntries(summaries.map((summary) => [summary.id, referenceSuffix({ amount: summary.referenceAmount, unit: summary.referenceUnit })])));
    });
    return () => controller.abort();
  }, [needed]);
  return (itemId) => suffixes[itemId] ?? '';
}

function AlertCard({ alert, fresh, suffix, onDelete }: { alert: PriceAlert; fresh: boolean; suffix: string; onDelete: () => void }) {
  const hit = alert.matchPrice !== undefined && !alert.paused;
  return (
    <View
      style={{
        backgroundColor: Colors.card,
        borderRadius: Radius.large,
        borderWidth: hit ? 2 : 1,
        borderColor: hit ? Colors.green : Colors.border,
        padding: Inset.card,
        gap: Spacing.two,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two }}>
        <Pressable
          onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: alert.itemId } })}
          accessibilityRole="button"
          accessibilityHint="Öffnet den Artikel"
          style={{ flex: 1, minHeight: TOUCH, justifyContent: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' }}>
            <AppText weight="extrabold" size={16} style={{ flexShrink: 1 }}>{alert.itemName}</AppText>
            {fresh ? <Pill tone="orange" label="Neu" /> : null}
          </View>
          {alert.bestPrice !== undefined ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
              <AppText size={13} color={Colors.textSecondary} style={{ flexShrink: 1 }}>
                Heute ab {formatEuro(alert.bestPrice)}{suffix}{alert.bestRetailer ? ` bei ${alert.bestRetailer}` : ''}
              </AppText>
              {alert.bestObservedAt ? <ObservedDate observation={{ observedAt: alert.bestObservedAt, demo: false }} /> : null}
            </View>
          ) : (
            <AppText size={13} color={Colors.textSecondary}>Gerade kein aktueller Preis</AppText>
          )}
        </Pressable>
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Preisalarm für ${alert.itemName} löschen`}
          style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={18} color={Colors.textSecondary} />
        </Pressable>
      </View>
      <AlertStatus alert={alert} suffix={suffix} compact />
    </View>
  );
}

// „Preisalarme“: alle Alarme des Kontos mit heutigem Bestpreis, Ziel und Treffer.
// Beim Öffnen gelten neue Treffer als gesehen; markiert bleiben sie bis zum nächsten Öffnen.
export default function AlertsScreen() {
  const { available, signedIn, alerts, status, refresh, remove, markSeen } = usePriceAlerts();
  const plus = usePlus();
  // Lokale Alarme, die nicht ins Konto passten (z. B. über der kostenlosen Grenze) oder keine Server-Preise haben.
  const { alarms: localAlarms } = useAppState();
  const suffixFor = useReferenceSuffixes(alerts);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const marked = useRef(false);

  useEffect(() => {
    if (status !== 'ready' || marked.current) return;
    marked.current = true;
    const unread = alerts.filter((alert) => alert.unread);
    if (!unread.length) return;
    // „Neu“ bleibt für diesen Besuch stehen, auch wenn der Server sie jetzt als gesehen kennt.
    markSeen(unread).then(() => setFreshIds(new Set(unread.map((alert) => alert.id)))).catch(() => {
      // Bleibt ungelesen und wird beim nächsten Öffnen erneut versucht.
      marked.current = false;
    });
  }, [status, alerts, markSeen]);

  if (!available || !signedIn) {
    return (
      <Page>
        <EmptyState
          title="Preisalarme"
          text={`${alertErrorText(new Error('not authenticated'))} Mit Konto bleiben sie auf allen Geräten erhalten; ohne Konto liegen sie nur auf diesem Gerät, Treffer stehen unter Mitteilungen.`}>
          {available ? (
            <View style={{ alignSelf: 'stretch' }}>
              <PrimaryButton label="Anmelden" onPress={() => router.push('/konto')} />
            </View>
          ) : null}
        </EmptyState>
      </Page>
    );
  }

  if (status === 'loading' || status === 'idle') {
    return (
      <Page>
        <ActivityIndicator color={Colors.primary} />
      </Page>
    );
  }

  if (status === 'error') {
    return (
      <Page>
        <EmptyState title="Preisalarme nicht geladen" text="Keine Verbindung. Versuch es gleich noch einmal.">
          <View style={{ alignSelf: 'stretch' }}>
            <SecondaryButton label="Erneut versuchen" onPress={() => void refresh()} />
          </View>
        </EmptyState>
      </Page>
    );
  }

  const confirmDelete = (alert: PriceAlert) =>
    Alert.alert('Preisalarm löschen?', alert.itemName, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => {
          setError(undefined);
          remove(alert.id).catch((failure: unknown) => setError(alertErrorText(failure)));
        },
      },
    ]);

  const paused = alerts.some((alert) => alert.paused);

  return (
    <Page>
      {alerts.length === 0 ? (
        <EmptyState
          title="Noch keine Preisalarme"
          text="Tippe bei einem Artikel auf „Preisalarm“. Korblo meldet sich, sobald er günstiger beobachtet wird oder deinen Wunschpreis erreicht."
        />
      ) : (
        <View style={{ gap: Spacing.three }}>
          {alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} fresh={alert.unread || freshIds.has(alert.id)} suffix={suffixFor(alert.itemId)} onDelete={() => confirmDelete(alert)} />
          ))}
        </View>
      )}

      {error ? <AppText size={13} color={Colors.danger}>{error}</AppText> : null}

      {localAlarms.length ? (
        <AppText size={13} color={Colors.textSecondary}>
          {localAlarms.length === 1 ? '1 weiterer Preisalarm ist' : `${localAlarms.length} weitere Preisalarme sind`} nur auf diesem Gerät gespeichert.
          Treffer stehen unter Mitteilungen.
        </AppText>
      ) : null}

      {paused ? (
        <PlusRequiredNote text={PAUSED_TEXT} />
      ) : !plus.active && alerts.length >= FREE_PRICE_ALERTS ? (
        <PlusRequiredNote text={ALERT_ERROR_TEXT.plus_required} />
      ) : null}

      <AppText size={12} color={Colors.textSecondary}>
        {plus.active ? 'Mit Korblo Plus: unbegrenzt viele Preisalarme. ' : `${Math.min(alerts.length, FREE_PRICE_ALERTS)} von ${FREE_PRICE_ALERTS} kostenlosen Preisalarmen. `}
        Korblo prüft täglich die beobachteten Preise in ganz Deutschland. Preise sind Beobachtungen mit Datum, keine Garantie.
      </AppText>
    </Page>
  );
}
