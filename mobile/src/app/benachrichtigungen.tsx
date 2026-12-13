import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { AlertStatus, PAUSED_TEXT } from '@/components/price-alert-status';
import { Group, Page, Row, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Icon, ObservedDate, Pill } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { getProduct } from '@/data/products';
import { loadBasicSummaries } from '@/lib/basics';
import type { InboxItem } from '@/lib/inbox';
import { observedDateText } from '@/lib/observed-date';
import { ALERT_ERROR_TEXT, alertErrorText, FREE_PRICE_ALERTS, isBasicAlertItem, referenceSuffix, type PriceAlert } from '@/lib/price-alerts';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useAppState, type PriceAlarm } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';
import { useAlertsInbox, usePriceAlerts } from '@/state/price-alerts-state';

const EMPTY_ALARMS = 'Noch keine Preisalarme. Tippe auf einer Produktseite auf „Preisalarm“.';

function openItem(item: InboxItem) {
  if (item.kind === 'alarm' && item.productId) {
    router.push({ pathname: '/produkt/[id]', params: { id: item.productId } });
  } else {
    router.push('/angebote');
  }
}

function openProduct(id: string) {
  router.push({ pathname: '/produkt/[id]', params: { id } });
}

function confirmDelete(name: string, onDelete: () => void) {
  Alert.alert('Preisalarm löschen?', name, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: 'Löschen', style: 'destructive', onPress: onDelete },
  ]);
}

// Namen der lokalen Alarme. `_version` ist priceData: Mit neuen Preisen ändert sich der Katalog.
function localAlarmRows(alarms: PriceAlarm[], _version: unknown) {
  return alarms.map((alarm) => {
    const product = getProduct(alarm.productId);
    return { alarm, name: product ? productTitle(product) : 'Gespeicherter Artikel' };
  });
}

function SectionTitle({ children }: { children: string }) {
  return (
    <AppText weight="bold" size={13} color={Colors.textSecondary} accessibilityRole="header" style={{ paddingHorizontal: Spacing.one, letterSpacing: 0.4 }}>
      {children.toUpperCase()}
    </AppText>
  );
}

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

// Eintrag im Eingang; „Entfernen“ daneben geht ohne langes Drücken, auch mit TalkBack.
function InboxEntry({ item, onOpen, onDismiss }: { item: InboxItem; onOpen: () => void; onDismiss: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        borderRadius: Radius.large,
        borderWidth: 1,
        borderColor: item.read ? Colors.border : Colors.primarySoft,
        backgroundColor: item.read ? Colors.card : Colors.unread,
        overflow: 'hidden',
      }}>
      <Pressable
        onPress={onOpen}
        onLongPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={[item.read ? undefined : 'Ungelesen', item.title, item.text, `Stand ${observedDateText(item.date)}`].filter(Boolean).join(', ')}
        accessibilityActions={[{ name: 'activate' }, { name: 'delete', label: 'Entfernen' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') onDismiss();
          else onOpen();
        }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          gap: Spacing.three,
          padding: Inset.row,
          paddingRight: 0,
          backgroundColor: pressed ? Colors.tile : 'transparent',
        })}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: Radius.medium,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: item.kind === 'alarm' ? Colors.greenSoft : Colors.primarySoft,
          }}>
          <Icon
            name={item.kind === 'alarm' ? { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' } : { ios: 'tag.fill', android: 'sell', web: 'sell' }}
            size={17}
            color={item.kind === 'alarm' ? Colors.green : Colors.primary}
          />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            <AppText weight={item.read ? 'semibold' : 'extrabold'} size={15} style={{ flex: 1 }} numberOfLines={2}>
              {item.title}
            </AppText>
            {item.read ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary }} />}
          </View>
          <AppText size={13} color={Colors.textSecondary}>
            {item.text}
          </AppText>
          <AppText size={11} color={Colors.textSecondary}>
            Stand: {observedDateText(item.date)}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} entfernen`}
        style={({ pressed }) => ({ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? Colors.tile : 'transparent' })}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={Colors.textSecondary} />
      </Pressable>
    </View>
  );
}

function DeleteButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Preisalarm für ${name} löschen`}
      style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={18} color={Colors.textSecondary} />
    </Pressable>
  );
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
          onPress={() => openProduct(alert.itemId)}
          accessibilityRole="button"
          accessibilityHint="Öffnet den Artikel"
          style={{ flex: 1, minHeight: TOUCH, justifyContent: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' }}>
            <AppText weight="extrabold" size={16} style={{ flexShrink: 1 }}>
              {alert.itemName}
            </AppText>
            {fresh ? <Pill tone="orange" label="Neu" /> : null}
          </View>
          {alert.bestPrice !== undefined ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
              <AppText size={13} color={Colors.textSecondary} style={{ flexShrink: 1 }}>
                Heute ab {formatEuro(alert.bestPrice)}
                {suffix}
                {alert.bestRetailer ? ` bei ${alert.bestRetailer}` : ''}
              </AppText>
              {alert.bestObservedAt ? <ObservedDate observation={{ observedAt: alert.bestObservedAt, demo: false }} /> : null}
            </View>
          ) : (
            <AppText size={13} color={Colors.textSecondary}>
              Gerade kein aktueller Preis
            </AppText>
          )}
        </Pressable>
        <DeleteButton name={alert.itemName} onPress={onDelete} />
      </View>
      <AlertStatus alert={alert} suffix={suffix} compact />
    </View>
  );
}

// Preisalarme ohne Konto: nur auf diesem Gerät (app-state), ohne Anmelde-Sperre.
function LocalAlarms() {
  const { alarms, removeAlarm, priceData } = useAppState();
  const rows = localAlarmRows(alarms, priceData);
  return (
    <>
      {rows.length === 0 ? (
        <AppText size={14} color={Colors.textSecondary}>
          {EMPTY_ALARMS}
        </AppText>
      ) : (
        <Group>
          {rows.map(({ alarm, name }, index) => (
            <Row
              key={alarm.productId}
              label={name}
              subtitle={`Wunschpreis ${formatEuro(alarm.targetPrice)}`}
              onPress={() => openProduct(alarm.productId)}
              right={<DeleteButton name={name} onPress={() => confirmDelete(name, () => removeAlarm(alarm.productId))} />}
              last={index === rows.length - 1}
            />
          ))}
        </Group>
      )}
      <AppText size={12} color={Colors.textSecondary}>
        Ohne Konto gelten Preisalarme nur auf diesem Gerät.
      </AppText>
    </>
  );
}

// Preisalarme im Konto mit heutigem Bestpreis, Ziel und Treffer. Beim Öffnen gelten neue Treffer
// als gesehen; „Neu“ bleibt für diesen Besuch stehen.
function AccountAlarms() {
  const { alerts, status, refresh, remove, markSeen } = usePriceAlerts();
  const plus = usePlus();
  // Lokale Alarme, die nicht ins Konto passten (z. B. über der kostenlosen Grenze).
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
    markSeen(unread).then(() => setFreshIds(new Set(unread.map((alert) => alert.id)))).catch(() => {
      // Bleibt ungelesen und wird beim nächsten Öffnen erneut versucht.
      marked.current = false;
    });
  }, [status, alerts, markSeen]);

  if (status === 'loading' || status === 'idle') return <ActivityIndicator color={Colors.primary} />;
  if (status === 'error') {
    return (
      <View style={{ gap: Spacing.two }}>
        <AppText size={14} color={Colors.textSecondary}>
          Preisalarme nicht geladen. Keine Verbindung.
        </AppText>
        <SecondaryButton label="Erneut versuchen" onPress={() => void refresh()} />
      </View>
    );
  }

  const deleteAlert = (alert: PriceAlert) =>
    confirmDelete(alert.itemName, () => {
      setError(undefined);
      remove(alert.id).catch((failure: unknown) => setError(alertErrorText(failure)));
    });
  const paused = alerts.some((alert) => alert.paused);

  return (
    <>
      {alerts.length === 0 ? (
        <AppText size={14} color={Colors.textSecondary}>
          {EMPTY_ALARMS}
        </AppText>
      ) : (
        <View style={{ gap: Spacing.three }}>
          {alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} fresh={alert.unread || freshIds.has(alert.id)} suffix={suffixFor(alert.itemId)} onDelete={() => deleteAlert(alert)} />
          ))}
        </View>
      )}
      {error ? (
        <AppText size={13} color={Colors.danger}>
          {error}
        </AppText>
      ) : null}
      {localAlarms.length ? (
        <AppText size={12} color={Colors.textSecondary}>
          {localAlarms.length === 1 ? '1 weiterer Preisalarm ist' : `${localAlarms.length} weitere Preisalarme sind`} nur auf diesem Gerät gespeichert.
        </AppText>
      ) : null}
      {paused ? (
        <PlusRequiredNote text={PAUSED_TEXT} />
      ) : !plus.active && alerts.length >= FREE_PRICE_ALERTS ? (
        <PlusRequiredNote text={ALERT_ERROR_TEXT.plus_required} />
      ) : null}
    </>
  );
}

// „Mitteilungen“: Eingang (erreichte Wunschpreise, Wochenangebote), die eigenen Preisalarme und der
// Weg zu den Einstellungen – ein Ort für alles, was Korblo meldet. /alarme leitet hierher.
export default function NotificationsScreen() {
  const { inbox, unreadCount, markRead, dismiss } = useAlertsInbox();
  const { available, signedIn } = usePriceAlerts();

  return (
    <Page contentStyle={{ gap: Spacing.three }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH }}>
        <SectionTitle>Neu</SectionTitle>
        {unreadCount > 0 ? (
          <Pressable onPress={() => markRead(inbox.map((item) => item.id))} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <AppText weight="bold" size={13} color={Colors.primary}>
              Alle als gelesen markieren
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {inbox.length === 0 ? (
        <EmptyState
          icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
          title="Keine neuen Mitteilungen"
          text="Hier erscheinen erreichte Wunschpreise und neue Angebote in deinen Märkten."
          style={{ paddingVertical: Spacing.four }}
        />
      ) : null}

      {inbox.map((item) => (
        <InboxEntry
          key={item.id}
          item={item}
          onOpen={() => {
            markRead([item.id]);
            openItem(item);
          }}
          onDismiss={() => dismiss(item.id)}
        />
      ))}

      <View style={{ height: Spacing.three }} />
      <SectionTitle>Deine Preisalarme</SectionTitle>
      {available && signedIn ? <AccountAlarms /> : <LocalAlarms />}

      <View style={{ height: Spacing.three }} />
      <Group>
        <Row
          icon={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }}
          tint={Colors.tintGray}
          label="Mitteilungen einstellen"
          onPress={() => router.push('/einstellungen/mitteilungen')}
          last
        />
      </Group>
    </Page>
  );
}
