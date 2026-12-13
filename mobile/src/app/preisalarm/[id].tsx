import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { ProductImage } from '@/components/product-image';
import { inputStyle, PrimaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, AppTextInput, Icon, ObservedDate } from '@/components/ui';
import { LocalAlarmSheet } from '@/components/local-alarm-sheet';
import { AlertStatus } from '@/components/price-alert-status';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { getProduct, type Product } from '@/data/products';
import { useBasicOffers } from '@/lib/basket-prices';
import {
  ALERT_ERROR_TEXT,
  alertErrorKind,
  FREE_PRICE_ALERTS,
  isAlertItemId,
  isBasicAlertItem,
  parsePriceInput,
  priceInputText,
  referenceSuffix,
  todayBestEstimate,
  type AlertErrorKind,
  type PriceAlert,
  type PriceEstimate,
} from '@/lib/price-alerts';
import { formatEuro, scopedToNearby } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useAppState } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';
import { usePriceAlerts } from '@/state/price-alerts-state';

type Mode = 'cheaper' | 'target';

function alertItemName(product: Product | undefined, fallback: string): string {
  if (!product) return fallback;
  return [productTitle(product), product.packageSize].filter(Boolean).join(' ');
}

function Choice({ selected, disabled, label, detail, onPress }: { selected: boolean; disabled?: boolean; label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
      accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.three,
        minHeight: TOUCH,
        padding: Inset.row,
        borderRadius: Radius.large,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? Colors.primary : Colors.border,
        backgroundColor: selected ? Colors.primarySoft : Colors.card,
        opacity: disabled ? 0.55 : 1,
      }}>
      <Icon
        name={selected ? { ios: 'largecircle.fill.circle', android: 'radio_button_checked', web: 'radio_button_checked' } : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }}
        size={20}
        color={selected ? Colors.primary : Colors.textSecondary}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="bold" size={15}>
          {label}
        </AppText>
        {detail ? (
          <AppText size={12} color={Colors.textSecondary}>
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

// Preisalarm: angemeldet im Konto (Server ist führend), sonst wie bisher nur auf diesem Gerät.
export default function PriceAlarmSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { available, signedIn } = usePriceAlerts();
  if (!id) return null;
  if (!available || !signedIn || !isAlertItemId(id)) return <LocalAlarmSheet id={id} accountHint={available && !signedIn && isAlertItemId(id)} />;
  return <AccountAlarmSheet id={id} />;
}

// Preisalarm im Konto (docs/PREISALARME.md): ohne Wunschpreis meldet Korblo jeden Preis unter dem
// heutigen Bestpreis, mit Wunschpreis jeden Preis bis zu diesem Betrag.
function AccountAlarmSheet({ id }: { id: string }) {
  const { status, alertFor } = usePriceAlerts();
  const product = getProduct(id);
  const basic = isBasicAlertItem(id);
  const { priceData } = useAppState();
  // Gleicher Schlüssel wie auf der Produktseite: die Angebote kommen dann aus dem Zwischenspeicher.
  const offersFor = useBasicOffers(basic ? [id] : [], priceData.loadedAt);
  const offers = basic ? offersFor(id) ?? [] : [];
  const reference = offers[0] ? { amount: offers[0].referenceAmount, unit: offers[0].referenceUnit } : undefined;
  const name = alertItemName(product, offers[0]?.basicName ?? id);

  const pad = { padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.four, paddingBottom: Spacing.six };

  const existing = alertFor(id);
  if (status === 'loading' && !existing) {
    return (
      <SheetScroll contentContainerStyle={pad}>
        <ActivityIndicator color={Colors.primary} />
      </SheetScroll>
    );
  }

  const estimate = todayBestEstimate(id, product ? scopedToNearby(product, null).prices : [], offers);
  return (
    <SheetScroll contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
      {/* Neu aufbauen, sobald der gespeicherte Alarm geladen ist (Vorbelegung). */}
      <AlertForm key={existing?.id ?? 'neu'} itemId={id} name={name} product={product} existing={existing} estimate={estimate} suffix={referenceSuffix(reference)} />
    </SheetScroll>
  );
}

function AlertForm({ itemId, name, product, existing, estimate, suffix }: {
  itemId: string;
  name: string;
  product?: Product;
  existing?: PriceAlert;
  estimate?: PriceEstimate;
  suffix: string;
}) {
  const { alerts, create, update, removeWithUndo } = usePriceAlerts();
  const plus = usePlus();
  // „Günstiger als heute“: beim neuen Alarm der heutige Bestpreis, beim gespeicherten der vom Anlegen.
  const baseline = existing ? existing.baselinePrice : estimate?.price;
  const [mode, setMode] = useState<Mode>(existing?.maxPrice !== undefined || baseline === undefined ? 'target' : 'cheaper');
  const [text, setText] = useState(existing?.maxPrice !== undefined ? priceInputText(existing.maxPrice) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AlertErrorKind | 'input'>();

  const limitReached = !existing && !plus.active && alerts.length >= FREE_PRICE_ALERTS;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      router.back();
    } catch (failure) {
      setError(alertErrorKind(failure));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const target = mode === 'target' ? parsePriceInput(text) : undefined;
    if (mode === 'target' && target === undefined) {
      setError('input');
      return;
    }
    void run(() => (existing ? update(existing.id, target ?? null) : create(itemId, name, target)));
  };

  const today = existing?.bestPrice !== undefined && existing.bestObservedAt
    ? { price: existing.bestPrice, observedAt: existing.bestObservedAt, retailer: existing.bestRetailer }
    : estimate;

  return (
    <>
      <SheetHeader title={existing ? 'Preisalarm aktiv' : 'Preisalarm setzen'} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        {product ? <ProductImage product={product} style={{ width: 56, height: 56 }} thumbnail /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" size={15}>{name}</AppText>
          {today ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
              <AppText size={13} color={Colors.textSecondary} style={{ flexShrink: 1 }}>
                Heute ab {formatEuro(today.price)}{suffix}{'retailer' in today && today.retailer ? ` bei ${today.retailer}` : ''}
              </AppText>
              <ObservedDate observation={{ observedAt: today.observedAt, demo: false }} />
            </View>
          ) : (
            <AppText size={13} color={Colors.textSecondary}>Noch kein Preis beobachtet</AppText>
          )}
        </View>
      </View>

      {existing ? <AlertStatus alert={existing} suffix={suffix} /> : null}

      <View accessibilityRole="radiogroup" accessibilityLabel="Wann melden?" style={{ gap: Spacing.two }}>
        <Choice
          selected={mode === 'cheaper'}
          disabled={baseline === undefined}
          label={baseline !== undefined ? `Melden, wenn es günstiger wird als heute (ab ${formatEuro(baseline)}${suffix})` : 'Melden, wenn es günstiger wird als heute'}
          detail={baseline === undefined ? ALERT_ERROR_TEXT.no_price : undefined}
          onPress={() => setMode('cheaper')}
        />
        <Choice selected={mode === 'target'} label="Wunschpreis angeben" detail={`Melden, sobald ein Preis höchstens so hoch ist${suffix ? ` (${suffix.trim()})` : ''}`} onPress={() => setMode('target')} />
      </View>

      {mode === 'target' ? (
        <View style={{ gap: Spacing.two }}>
          <AppText weight="bold" size={13} color={Colors.textSecondary}>
            {`WUNSCHPREIS IN €${suffix.toUpperCase()}`}
          </AppText>
          <AppTextInput
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (error === 'input') setError(undefined);
            }}
            placeholder="z. B. 1,49"
            placeholderTextColor={Colors.textSecondary}
            keyboardType="decimal-pad"
            accessibilityLabel={`Wunschpreis in Euro${suffix}`}
            maxLength={8}
            style={inputStyle()}
          />
        </View>
      ) : null}

      {error === 'plus_required' || limitReached ? (
        <PlusRequiredNote text={ALERT_ERROR_TEXT.plus_required} />
      ) : error ? (
        <AppText size={13} color={Colors.danger} accessibilityLiveRegion="polite">
          {error === 'input' ? 'Bitte gib einen Wunschpreis ein, z. B. 1,49.' : ALERT_ERROR_TEXT[error]}
        </AppText>
      ) : null}
      {error === 'not_authenticated' ? <PrimaryButton label="Anmelden" onPress={() => router.replace('/konto')} /> : null}

      <PrimaryButton
        label={busy ? 'Bitte warten …' : existing ? 'Wunschpreis speichern' : 'Alarm speichern'}
        disabled={busy || limitReached}
        onPress={save}
      />

      {existing ? (
        // Ohne Rückfrage; danach 5 Sekunden „Rückgängig“ unten auf der Seite darunter (lib/undo.ts).
        <Pressable onPress={() => { removeWithUndo(existing.id); router.back(); }} disabled={busy} accessibilityRole="button" style={{ alignItems: 'center', minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText weight="bold" size={14} color={Colors.danger}>
            Alarm löschen
          </AppText>
        </Pressable>
      ) : (
        <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          {plus.active
            ? 'Mit Korblo Plus: unbegrenzt viele Preisalarme'
            : `${Math.min(alerts.length, FREE_PRICE_ALERTS)} von ${FREE_PRICE_ALERTS} kostenlosen Preisalarmen genutzt – mit Plus unbegrenzt`}
        </AppText>
      )}

      <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        Korblo prüft täglich die beobachteten Preise in ganz Deutschland (ohne App-Preise und persönliche Coupons).
        Preise sind Beobachtungen mit Datum, keine Garantie.
      </AppText>
    </>
  );
}
