import { router } from 'expo-router';
import { Linking, Platform, Pressable, View } from 'react-native';

import { SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { AppText, Icon, Kicker, StoreBadge } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Store, StoreId } from '@/data/stores';
import type { MarketOption, PlanChoice } from '@/lib/list-plan';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useListPlan } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

// Route zur Filiale: Apple Karten auf dem iPhone, sonst Google Maps.
function openRoute(store: Store) {
  const target = Number.isFinite(store.latitude) && store.latitude !== 0
    ? `${store.latitude},${store.longitude}`
    : `${store.name}, ${store.address}`;
  const url = Platform.OS === 'ios'
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(target)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}`;
  void Linking.openURL(url);
}

function Choice({ selected, label, hint, onPress, children }: {
  selected: boolean; label: string; hint?: string; onPress: () => void; children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 8, paddingHorizontal: 10,
        borderRadius: Radius.row, backgroundColor: selected ? Colors.butter : pressed ? Colors.butterSoft : Colors.card,
      })}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 2, borderColor: selected ? Colors.text : Colors.border }} />
      {children}
    </Pressable>
  );
}

// Märkte vergleichen (Blatt aus der Liste): vollständige Märkte nach Summe, Märkte mit Lücken
// getrennt, Aufteilung auf zwei Märkte nur, wenn sie alles abdeckt. Antippen wählt den Markt.
export default function ComparisonSheet() {
  const { getStore, setPlanChoice, cart } = useAppState();
  const { plan, products } = useListPlan();

  if (!plan || !cart.length) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText size={15} color={Colors.textSecondary}>Deine Liste ist leer. Füge Artikel hinzu, um Märkte zu vergleichen.</AppText>
      </SheetScroll>
    );
  }

  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? productTitle(product) : id;
  };
  const cheapest = plan.completeMarkets[0] ?? plan.partialMarkets[0];
  const choose = (choice: PlanChoice) => {
    // Den günstigsten Markt zu wählen heißt: wieder automatisch.
    setPlanChoice(choice.kind === 'store' && choice.storeId === cheapest?.storeId ? { kind: 'auto' } : choice);
    router.back();
  };
  const selected = (storeId: StoreId) => plan.mode === 'store' && plan.storeIds[0] === storeId;
  const distance = (store: Store) =>
    Number.isFinite(store.distanceKm) ? `${store.distanceKm.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : undefined;

  const marketRow = (option: MarketOption) => {
    const store = getStore(option.storeId);
    const missing = option.missingProductIds;
    const meta = option.complete
      ? [distance(store), selected(option.storeId) ? 'gewählt' : undefined].filter(Boolean).join(' · ')
      : `${option.availableCount} von ${cart.length} · ${missing.length === 1 ? `${nameOf(missing[0])} fehlt` : `${missing.length} Artikel fehlen`}`;
    const amount = formatEuro(option.total);
    return (
      <Choice
        key={option.storeId}
        selected={selected(option.storeId)}
        label={`${store.name}, ${option.complete ? amount : `ohne fehlende Artikel ${amount}`}. ${meta}`}
        hint="Wählt diesen Markt für deine Liste"
        onPress={() => choose({ kind: 'store', storeId: option.storeId })}>
        <StoreBadge storeId={option.storeId} size="large" />
        <View style={{ flex: 1 }}>
          <AppText weight="extrabold" size={15} numberOfLines={1}>{store.name}</AppText>
          <AppText size={12} weight={option.complete ? 'regular' : 'bold'} color={option.complete ? Colors.textSecondary : Colors.warningText} numberOfLines={2}>{meta}</AppText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <AppText weight="extrabold" size={17} color={option.complete ? Colors.text : Colors.textSecondary}>{amount}</AppText>
          {option.complete ? null : <AppText size={11} color={Colors.textSecondary}>unvollständig</AppText>}
        </View>
      </Choice>
    );
  };

  const split = plan.split;
  const routeStore = plan.storeIds[0] ? getStore(plan.storeIds[0]) : undefined;

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: 10, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={22} accessibilityRole="header">Wo ist deine Liste am günstigsten?</AppText>

      {plan.completeMarkets.length ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>Alle Artikel da</Kicker>
          {plan.completeMarkets.map(marketRow)}
        </>
      ) : (
        <AppText size={14} color={Colors.textSecondary}>Kein Markt hat Preise für alle deine Artikel.</AppText>
      )}

      {plan.partialMarkets.length ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>Nicht alles da</Kicker>
          {plan.partialMarkets.map(marketRow)}
        </>
      ) : null}

      {split ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>Auf zwei Märkte aufteilen</Kicker>
          <Choice
            selected={plan.mode === 'split'}
            label={`${split.storeIds.map((id) => getStore(id).name).join(' und ')}, ${formatEuro(split.total)}`}
            hint="Teilt deinen Einkauf auf diese zwei Märkte auf"
            onPress={() => choose({ kind: 'split' })}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {split.storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="extrabold" size={15}>{split.storeIds.map((id) => getStore(id).name).join(' + ')}</AppText>
              <AppText size={12} color={Colors.green} weight="bold">
                {split.saving > 0.004 ? `${formatEuro(split.saving)} günstiger, dafür zwei Wege` : 'Alle Artikel in zwei Märkten'}
              </AppText>
            </View>
            <AppText weight="extrabold" size={17}>{formatEuro(split.total)}</AppText>
          </Choice>
        </>
      ) : null}

      {routeStore ? (
        <SecondaryButton label={`Route zu ${routeStore.name}`} onPress={() => openRoute(routeStore)} style={{ marginTop: Spacing.three }} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', minHeight: TOUCH, paddingTop: Spacing.two }}>
        <Icon name={{ ios: 'info.circle', android: 'info', web: 'info' }} size={14} color={Colors.textSecondary} />
        <AppText size={11} color={Colors.textSecondary} style={{ flex: 1 }}>
          Summen sind Schätzungen aus Preisbeobachtungen. Bei unvollständigen Märkten fehlen Artikel in der Summe.
        </AppText>
      </View>
    </SheetScroll>
  );
}
