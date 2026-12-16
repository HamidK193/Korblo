import { ProductImage } from '@/components/product-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { NotificationPermissionHint } from '@/components/notification-hint';
import { openAppSettings, PrimaryButton, SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, Icon, ObservedDate, StoreBadge, SupportingText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { getProduct } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { requestNotificationPermission, useNotificationPermission } from '@/lib/alarm-notifications';
import { cheapestPrice, formatEuro, scopedToNearby } from '@/lib/pricing';
import { offerUndo } from '@/lib/undo';
import { FREE_ALARM_LIMIT, useAppState } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';
import { productTitle } from '@/lib/product-title';
import { usePriceHistory } from '@/lib/price-history';

const STEP = 0.1;

function StepButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, backgroundColor: pressed ? Colors.butterSoft : Colors.tile,
        alignItems: 'center', justifyContent: 'center',
      })}>
      <AppText weight="bold" size={22}>
        {label}
      </AppText>
    </Pressable>
  );
}

// Preisalarm nur auf diesem Gerät (ohne Konto bzw. für Artikel ohne Server-Preise): Wunschpreis,
// Märkte und lokale Mitteilung. Angemeldet gelten die Alarme im Konto (app/preisalarm/[id].tsx).
export function LocalAlarmSheet({ id, accountHint }: { id: string; accountHint: boolean }) {
  const product = getProduct(id);
  const { alarms, saveAlarm, removeAlarm, activeStoreIds, stores, getStore, nearby, notifications } = useAppState();
  const plus = usePlus();
  const existing = alarms.find((item) => item.productId === id);
  const best = product ? cheapestPrice(scopedToNearby(product, nearby), activeStoreIds) : undefined;

  const [target, setTarget] = useState(() => existing?.targetPrice ?? Math.max(0.1, Math.round(((best?.price ?? 1) - STEP) * 10) / 10));
  const [storeIds, setStoreIds] = useState<StoreId[]>(existing?.storeIds ?? activeStoreIds);
  const [push, setPush] = useState(existing?.push ?? true);
  const [permission, setPermission] = useNotificationPermission();
  // Gespeichert, aber Mitteilungen nicht erlaubt: Hinweis statt sofort schließen.
  const [savedWithoutPermission, setSavedWithoutPermission] = useState(false);
  // Tiefstpreis aus dem echten Verlauf (Demo-Artikel: Beispielverlauf).
  const history = usePriceHistory(product?.id, Boolean(product) && !product?.history.length);

  if (!product || !best) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText weight="bold">Produkt nicht gefunden.</AppText>
      </View>
    );
  }

  const days = history.status === 'ready' ? history.days.map((day) => day.price) : [];
  const lowest = Math.min(...product.history, ...days, best.price);
  const lowestLabel = product.history.length || days.length ? 'Tiefstpreis der letzten 8 Wochen' : 'Günstigster beobachteter Preis';
  const usedOther = alarms.filter((item) => item.productId !== product.id).length;
  const limitReached = !plus.active && !existing && usedOther >= FREE_ALARM_LIMIT;

  const toggle = (storeId: StoreId) =>
    setStoreIds((current) => (current.includes(storeId) ? current.filter((item) => item !== storeId) : [...current, storeId]));

  const changeTarget = (delta: number) => setTarget((current) => Math.max(0.1, Math.round((current + delta) * 100) / 100));

  // Mit Mitteilung: erst jetzt nach der Erlaubnis fragen (nie beim Start). Ohne Erlaubnis bleibt der
  // Alarm in der App (Inbox) und das Blatt zeigt den Weg zu den Einstellungen.
  const save = async () => {
    saveAlarm({ productId: product.id, targetPrice: target, storeIds, push });
    if (push && notifications.priceAlerts && permission !== 'granted') {
      const result = await requestNotificationPermission();
      setPermission(result);
      if (result === 'denied') {
        setSavedWithoutPermission(true);
        return;
      }
    }
    router.back();
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.five, paddingBottom: Spacing.six }}>
      <SheetHeader title="Preisalarm setzen" />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <ProductImage product={product} style={{ width: 56, height: 56 }} thumbnail />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={15}>
            {productTitle(product)} {product.packageSize}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two }}>
            <SupportingText style={{ flexShrink: 1 }}>Ab {formatEuro(best.price)} bei {getStore(best.storeId).name}</SupportingText>
            <ObservedDate observation={best} />
          </View>
        </View>
      </View>

      <View style={{ gap: Spacing.three }}>
        <AppText weight="bold" size={13} color={Colors.textSecondary}>
          BENACHRICHTIGE MICH UNTER
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.large, padding: Inset.card }}>
          <StepButton label="−" accessibilityLabel="Wunschpreis senken" onPress={() => changeTarget(-STEP)} />
          <AppText weight="extrabold" size={34}>
            {formatEuro(target)}
          </AppText>
          <StepButton label="+" accessibilityLabel="Wunschpreis erhöhen" onPress={() => changeTarget(STEP)} />
        </View>
        <SupportingText color={Colors.greenText}>
          {lowestLabel}: {formatEuro(lowest)}
        </SupportingText>
      </View>

      <View style={{ gap: Spacing.three }}>
        <AppText weight="bold" size={13} color={Colors.textSecondary}>
          IN DIESEN MÄRKTEN
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {stores.map((store) => {
            const selected = storeIds.includes(store.id);
            return (
              <Pressable
                key={store.id}
                accessibilityRole="checkbox"
                accessibilityLabel={store.name}
                accessibilityState={{ checked: selected }}
                onPress={() => toggle(store.id)}
                style={{
                  width: '31.5%',
                  alignItems: 'center',
                  gap: Spacing.two,
                  paddingVertical: Inset.compact,
                  borderRadius: Radius.medium,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? Colors.primary : Colors.border,
                  opacity: selected ? 1 : 0.55,
                }}>
                <StoreBadge storeId={store.id} size="large" />
                <AppText weight="semibold" size={12}>
                  {store.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.large, padding: Inset.row }}>
        <Icon name={{ ios: 'bell.badge', android: 'notifications_active', web: 'notifications_active' }} size={20} color={Colors.primary} />
        <View style={{ flex: 1 }}>
          <AppText weight="semibold" size={15}>
            Mitteilung
          </AppText>
          <SupportingText>
            {notifications.priceAlerts
              ? 'Auf diesem Handy, wenn Korblo beim Öffnen oder Aktualisieren den Wunschpreis findet'
              : 'Preisalarme sind unter Mitteilungen einstellen ausgeschaltet'}
          </SupportingText>
        </View>
        <Switch value={push} onValueChange={setPush} trackColor={{ true: Colors.action }} accessibilityLabel="Mitteilung" />
      </View>

      {push && notifications.priceAlerts && permission === 'denied' && !savedWithoutPermission ? (
        <NotificationPermissionHint permission={permission} onRequest={() => undefined} />
      ) : null}

      {limitReached ? (
        <View style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
          <AppText weight="bold" size={14} color={Colors.primaryDark}>
            {FREE_ALARM_LIMIT} von {FREE_ALARM_LIMIT} kostenlosen Alarmen genutzt
          </AppText>
          <AppText size={13} color={Colors.primaryDark}>
            Mit Korblo Plus werden Preisalarme unbegrenzt – bald verfügbar.
          </AppText>
        </View>
      ) : null}

      {savedWithoutPermission ? (
        <View style={{ backgroundColor: Colors.warningSoft, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
          <AppText weight="bold" size={14} color={Colors.warningText}>
            Preisalarm gespeichert
          </AppText>
          <AppText size={13} color={Colors.warningText}>
            Mitteilungen sind für Korblo ausgeschaltet. Erreichte Wunschpreise siehst du in der App unter Mitteilungen.
          </AppText>
          <SecondaryButton label="Einstellungen öffnen" onPress={openAppSettings} />
          <PrimaryButton label="Fertig" onPress={() => router.back()} />
        </View>
      ) : (
        <PrimaryButton
          label={existing ? 'Alarm aktualisieren' : 'Alarm speichern'}
          disabled={limitReached || storeIds.length === 0}
          onPress={() => void save()}
        />
      )}

      {existing ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            // Ohne Rückfrage; danach 5 Sekunden „Rückgängig“ (lib/undo.ts).
            removeAlarm(product.id);
            offerUndo({ text: 'Preisalarm gelöscht', undo: () => saveAlarm(existing) });
            router.back();
          }}
          style={{ alignItems: 'center', minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText weight="bold" size={14} color={Colors.danger}>
            Alarm löschen
          </AppText>
        </Pressable>
      ) : (
        <SupportingText>
          {plus.active
            ? 'Mit Korblo Plus: unbegrenzt viele Preisalarme'
            : `${usedOther} von ${FREE_ALARM_LIMIT} kostenlosen Alarmen genutzt – mit Plus unbegrenzt`}
        </SupportingText>
      )}
      {accountHint ? (
        <Pressable onPress={() => router.replace('/konto')} accessibilityRole="button" style={{ alignItems: 'center', minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText size={12} weight="bold" color={Colors.primary} style={{ textAlign: 'center' }}>
            Mit Konto bleiben deine Preisalarme auf allen Geräten erhalten – anmelden
          </AppText>
        </Pressable>
      ) : null}
    </SheetScroll>
  );
}
