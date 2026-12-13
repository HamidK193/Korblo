import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { AppText, Icon, Kicker, StoreBadge } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Store, StoreId } from '@/data/stores';
import type { MarketOption, PlanChoice } from '@/lib/list-plan';
import { openRoute } from '@/lib/maps';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useListPlan } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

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
// getrennt, Aufteilung auf zwei Märkte nur, wenn sie alles abdeckt, auf drei nur mit Plus (Regel 6a in
// docs/LISTE_PLAN.md; ohne Plus nur ein leiser Hinweis). Antippen wählt den Markt.
export default function ComparisonSheet() {
  const { getStore, setPlanChoice, cart } = useAppState();
  const { plan, products } = useListPlan();

  if (!plan || !cart.length) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText size={15} color={Colors.textSecondary}>Dein Korb ist leer. Füge Artikel hinzu, um Märkte zu vergleichen.</AppText>
      </SheetScroll>
    );
  }

  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    // Noch nicht geladene Artikel nie mit ihrer internen Kennung nennen.
    return product ? productTitle(product) : '1 Artikel';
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
        hint="Wählt diesen Markt für deinen Korb"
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
  const three = plan.three;
  const splitCount = plan.mode === 'split' ? plan.storeIds.length : 0;
  const teaser = plan.threeTeaser;
  const teaserText = teaser
    ? `Mit Plus: auf drei Märkte aufteilen, ${teaser.extraSaving > 0.004 ? `${formatEuro(teaser.extraSaving)} günstiger` : 'dann hat jeder Artikel einen Preis'}`
    : undefined;
  const routeStore = plan.storeIds[0] ? getStore(plan.storeIds[0]) : undefined;

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: 10, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={22} accessibilityRole="header">Wo ist dein Korb am günstigsten?</AppText>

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
            selected={splitCount === 2}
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

      {three ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>Auf drei Märkte aufteilen</Kicker>
          <Choice
            selected={splitCount === 3}
            label={`${three.storeIds.map((id) => getStore(id).name).join(', ')}, ${formatEuro(three.total)}`}
            hint="Teilt deinen Einkauf auf diese drei Märkte auf"
            onPress={() => choose({ kind: 'split3' })}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {three.storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="extrabold" size={15}>{three.storeIds.map((id) => getStore(id).name).join(' + ')}</AppText>
              <AppText size={12} color={Colors.green} weight="bold">
                {three.extraSaving > 0.004 ? `${formatEuro(three.extraSaving)} günstiger als zwei Märkte, dafür drei Wege` : 'Alle Artikel in drei Märkten'}
              </AppText>
            </View>
            <AppText weight="extrabold" size={17}>{formatEuro(three.total)}</AppText>
          </Choice>
        </>
      ) : null}

      {teaserText ? (
        <Pressable
          onPress={() => router.push('/plus')}
          accessibilityRole="button"
          accessibilityHint="Öffnet Korblo Plus"
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', marginTop: Spacing.one, opacity: pressed ? 0.7 : 1 })}>
          <AppText weight="bold" size={13} color={Colors.textSecondary}>{teaserText} ›</AppText>
        </Pressable>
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
