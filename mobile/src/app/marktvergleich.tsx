import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { AppText, Icon, Kicker, StoreBadge } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Store, StoreId } from '@/data/stores';
import type { MarketOption, PlanChoice } from '@/lib/list-plan';
import { openRoute } from '@/lib/maps';
import { formatEuro, formatKm } from '@/lib/pricing';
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
  const { t } = useLanguage();
  const { getStore, setPlanChoice, cart } = useAppState();
  const { plan, products } = useListPlan();

  if (!plan || !cart.length) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText size={15} color={Colors.textSecondary}>{t('compare.empty')}</AppText>
      </SheetScroll>
    );
  }

  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    // Noch nicht geladene Artikel nie mit ihrer internen Kennung nennen.
    return product ? productTitle(product) : t('common.item', { count: 1 });
  };
  const choose = (choice: PlanChoice) => {
    // Bei einer ausdrücklich gewählten Filiale darf der Plan auch bei Preislücken nicht aufteilen.
    setPlanChoice(choice);
    router.back();
  };
  const selected = (storeId: StoreId) => !plan.pricePerItem && plan.mode === 'store' && plan.storeIds[0] === storeId;
  const distance = (store: Store) =>
    Number.isFinite(store.distanceKm) ? formatKm(store.distanceKm) : undefined;

  const marketRow = (option: MarketOption) => {
    const store = getStore(option.storeId);
    const missing = option.missingProductIds;
    const meta = option.complete
      ? [distance(store), selected(option.storeId) ? t('compare.chosen') : undefined].filter(Boolean).join(' · ')
      : `${t('compare.count', { count: option.availableCount, total: cart.length })} · ${missing.length === 1 ? t('basket.missingNamed', { name: nameOf(missing[0]) }) : t('basket.missingMany', { count: missing.length })}`;
    const amount = formatEuro(option.total);
    return (
      <Choice
        key={option.storeId}
        selected={selected(option.storeId)}
        label={`${store.name}, ${option.complete ? amount : t('compare.excludesMissing', { price: amount })}. ${meta}`}
        hint={t('compare.selectHint')}
        onPress={() => choose({ kind: 'store', storeId: option.storeId })}>
        <StoreBadge storeId={option.storeId} size="large" />
        <View style={{ flex: 1 }}>
          <AppText weight="extrabold" size={15} numberOfLines={1}>{store.name}</AppText>
          <AppText size={12} weight={option.complete ? 'regular' : 'bold'} color={option.complete ? Colors.textSecondary : Colors.warningText} numberOfLines={2}>{meta}</AppText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <AppText weight="extrabold" size={17} color={option.complete ? Colors.text : Colors.textSecondary}>{amount}</AppText>
          {option.complete ? null : <AppText size={11} color={Colors.textSecondary}>{t('compare.incomplete')}</AppText>}
        </View>
      </Choice>
    );
  };

  const split = plan.split;
  const three = plan.three;
  const teaser = plan.threeTeaser;
  const teaserText = teaser
    ? t('compare.plusReason', { reason: teaser.extraSaving > 0.004 ? t('compare.plusSaving', { price: formatEuro(teaser.extraSaving) }) : t('compare.plusCoverage') })
    : undefined;
  const routeStore = plan.storeIds[0] ? getStore(plan.storeIds[0]) : undefined;

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: 10, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={22} accessibilityRole="header">{t('compare.heading')}</AppText>

      {plan.completeMarkets.length ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>{t('compare.all')}</Kicker>
          {plan.completeMarkets.map(marketRow)}
        </>
      ) : (
        <AppText size={14} color={Colors.textSecondary}>{t('compare.noComplete')}</AppText>
      )}

      {plan.partialMarkets.length ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>{t('compare.partial')}</Kicker>
          {plan.partialMarkets.map(marketRow)}
        </>
      ) : null}

      {split ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>{t('compare.splitTwo')}</Kicker>
          <Choice
            selected={plan.choice.kind === 'split'}
            label={`${split.storeIds.map((id) => getStore(id).name).join(` ${t('compare.and')} `)}, ${formatEuro(split.total)}`}
            hint={t('compare.splitTwoHint')}
            onPress={() => choose({ kind: 'split' })}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {split.storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="extrabold" size={15}>{split.storeIds.map((id) => getStore(id).name).join(' + ')}</AppText>
              <AppText size={12} color={Colors.green} weight="bold">
                {split.saving > 0.004 ? t('compare.splitTwoSavings', { price: formatEuro(split.saving) }) : t('compare.splitTwoAll')}
              </AppText>
            </View>
            <AppText weight="extrabold" size={17}>{formatEuro(split.total)}</AppText>
          </Choice>
        </>
      ) : null}

      {three ? (
        <>
          <Kicker style={{ marginTop: Spacing.two }}>{t('compare.splitThree')}</Kicker>
          <Choice
            selected={plan.choice.kind === 'split3'}
            label={`${three.storeIds.map((id) => getStore(id).name).join(', ')}, ${formatEuro(three.total)}`}
            hint={t('compare.splitThreeHint')}
            onPress={() => choose({ kind: 'split3' })}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {three.storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="extrabold" size={15}>{three.storeIds.map((id) => getStore(id).name).join(' + ')}</AppText>
              <AppText size={12} color={Colors.green} weight="bold">
                {three.extraSaving > 0.004 ? t('compare.splitThreeSavings', { price: formatEuro(three.extraSaving) }) : t('compare.splitThreeAll')}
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
          accessibilityHint={t('compare.opensPlus')}
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', marginTop: Spacing.one, opacity: pressed ? 0.7 : 1 })}>
          <AppText weight="bold" size={13} color={Colors.textSecondary}>{teaserText} ›</AppText>
        </Pressable>
      ) : null}

      {routeStore ? (
        <SecondaryButton label={t('compare.routeTo', { store: routeStore.name })} onPress={() => openRoute(routeStore)} style={{ marginTop: Spacing.three }} />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', minHeight: TOUCH, paddingTop: Spacing.two }}>
        <Icon name={{ ios: 'info.circle', android: 'info', web: 'info' }} size={14} color={Colors.textSecondary} />
        <AppText size={11} color={Colors.textSecondary} style={{ flex: 1 }}>
          {t('compare.estimate')}
        </AppText>
      </View>
    </SheetScroll>
  );
}
