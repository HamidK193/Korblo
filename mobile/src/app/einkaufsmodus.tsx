import { useKeepAwake } from 'expo-keep-awake';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLanguage } from '@/i18n/language';

import { ProductImage } from '@/components/product-image';
import { AppText, CheckCircle, DisplayText, Kicker, observationText, ObservedDate, StoreBadge } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, type Product } from '@/data/products';
import { categoryLabel } from '@/i18n/catalog-labels';
import { itemsByStore, partialTotalLabel, storeStep, type PlanItem } from '@/lib/list-plan';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useListPlan } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

type Line = { item: PlanItem; product: Product };

// Eine große Abhak-Zeile; Preis und Summe kommen aus dem Einkaufsplan (wie in der Liste).
function ShoppingRow({ item, product }: Line) {
  const { t } = useLanguage();
  const { checked, toggleChecked } = useAppState();
  const isChecked = checked.includes(product.id);
  const title = productTitle(product);
  const observation = item.observation;
  const detail = observation ? observation.offerName : t('basket.noPriceHere');
  return (
    <Pressable
      onPress={() => toggleChecked(product.id)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isChecked }}
      accessibilityLabel={`${item.quantity} × ${title}, ${product.packageSize}.${detail ? ` ${detail}` : ''}${observation ? `, ${formatEuro(item.lineTotal ?? 0)}, ${observationText(observation, t)}` : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8, paddingLeft: 8, paddingRight: 14,
        borderRadius: Radius.row, backgroundColor: pressed ? Colors.butterSoft : Colors.card,
      })}>
      <View style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <CheckCircle checked={isChecked} />
      </View>
      <ProductImage product={product} thumbnail iconSize={22}
        style={{ width: TOUCH, height: TOUCH, backgroundColor: Colors.card, opacity: isChecked ? 0.55 : 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="extrabold" size={16} numberOfLines={3} color={isChecked ? Colors.textSecondary : Colors.text}
          style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
          {item.quantity} × {title} · {product.packageSize}
        </AppText>
        {detail ? (
          <AppText size={12} numberOfLines={2} weight={observation ? 'regular' : 'bold'} color={observation ? Colors.textSecondary : Colors.warningText}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        {item.lineTotal !== undefined ? (
          <DisplayText size={18} color={isChecked ? Colors.textSecondary : Colors.text}>{formatEuro(item.lineTotal)}</DisplayText>
        ) : (
          <AppText weight="bold" size={18} color={Colors.textSecondary}>–</AppText>
        )}
        {observation ? <ObservedDate observation={observation} /> : null}
      </View>
    </Pressable>
  );
}

// Artikel eines Markts nach Kategorie (Gang).
function ByCategory({ lines }: { lines: Line[] }) {
  const { language, t } = useLanguage();
  const groups = categories
    .map((category) => ({ category, items: lines.filter(({ product }) => product.categoryId === category.id) }))
    .filter((group) => group.items.length > 0);
  const rest = lines.filter(({ product }) => !categories.some((category) => category.id === product.categoryId));
  return (
    <>
      {groups.map(({ category, items }) => (
        <View key={category.id} style={{ gap: Spacing.two }}>
          <Kicker style={{ marginTop: Spacing.one }}>{categoryLabel(category.id, category.label, language)}</Kicker>
          {items.map((line) => <ShoppingRow key={line.product.id} {...line} />)}
        </View>
      ))}
      {rest.length ? (
        <View style={{ gap: Spacing.two }}>
          <Kicker style={{ marginTop: Spacing.one }}>{t('shop.other')}</Kicker>
          {rest.map((line) => <ShoppingRow key={line.product.id} {...line} />)}
        </View>
      ) : null}
    </>
  );
}

// Einkaufen im Markt: derselbe Plan wie in der Liste. Bei mehreren Märkten stehen die Artikel
// nach Laden getrennt („Zuerst Lidl“, „Dann Rewe“, „Zuletzt Edeka“), darin nach Gang. Der Bildschirm bleibt an.
export default function ShoppingModeScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  useKeepAwake();
  const { checked, finishShopping, clearList, getStore } = useAppState();
  const { plan, products, loading } = useListPlan();

  const lines: Line[] = (plan?.items ?? []).flatMap((item) => (item.product ? [{ item, product: item.product }] : []));
  const done = lines.filter(({ product }) => checked.includes(product.id)).length;
  const demo = lines.some(({ item }) => item.observation?.demo);
  const progress = lines.length ? done / lines.length : 0;
  const names = (plan?.storeIds ?? []).map((id) => getStore(id).name).join(' + ');
  const sections = plan && (plan.mode === 'split' || (plan.pricePerItem && plan.storeIds.length > 0))
    ? itemsByStore(plan)
    : undefined;
  const withoutPrice = sections ? lines.filter(({ item }) => !item.storeId) : [];
  // Titel wie der Knopf im Korb („Einkaufen bei Rewe“), keine zweite große Überschrift.
  const title = plan?.mode === 'split' ? t('basket.shopSplit', { count: plan.storeIds.length }) : names ? t('basket.shopAt', { names }) : t('basket.shop');
  const total = lines.length;

  const finish = (removeAll: boolean) => {
    const trip = plan ? finishShopping(plan, products) : undefined;
    if (removeAll) clearList();
    if (trip) {
      router.replace({ pathname: '/einkauf-fertig', params: { id: trip.id } });
    } else {
      router.back();
    }
  };
  // Ist noch nicht alles erledigt, fragt die App nach (wie auf dem iPhone). Ohne Haken endet der
  // Einkaufsmodus ohne Frage, der Korb bleibt.
  const onFinish = () => {
    if (done === 0 || done === total) {
      finish(false);
      return;
    }
    Alert.alert(t('shop.finishConfirm'), t('shop.finishedCount', { count: done, total }), [
      { text: t('shop.removeChecked'), onPress: () => finish(false) },
      { text: t('shop.removeAll', { count: total }), style: 'destructive', onPress: () => finish(true) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  // Während die Preise des Korbs laden, nicht „0 von 0 erledigt“ zeigen.
  if (!plan && loading) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel={t('shop.loadingLabel')}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, backgroundColor: Colors.background }}>
        <Stack.Screen options={{ title, headerLargeTitle: false }} />
        <ActivityIndicator color={Colors.primary} />
        <AppText size={14} color={Colors.textSecondary}>{t('shop.loading')}</AppText>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <Stack.Screen options={{ title, headerLargeTitle: false }} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.five, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <AppText size={14} weight="bold" color={Colors.textSecondary}>
            {t('shop.progressText', { count: done, total })}{plan?.storeIds.length ? ` · ${t('basket.approx', { price: formatEuro(plan.total) })}` : ''}
          </AppText>
          {/* Fehlen Preise, ist die Summe nur ein Teil des Korbs: gleiche Beschriftung wie im Korb. */}
          {plan?.storeIds.length && partialTotalLabel(plan, t) ? (
            <AppText size={12} weight="bold" color={Colors.warningText}>{partialTotalLabel(plan, t)}</AppText>
          ) : null}
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t('shop.progress')}
          accessibilityValue={{ min: 0, max: total, now: done }}
          style={{ height: 8, borderRadius: 4, backgroundColor: Colors.divider, overflow: 'hidden', marginBottom: Spacing.one }}>
          <View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: 4, backgroundColor: Colors.greenFill }} />
        </View>

        {sections ? sections.map(({ storeId, items }, index, all) => {
          const storeLines = lines.filter(({ item }) => items.includes(item));
          const sum = items.reduce((subtotal, item) => subtotal + (item.lineTotal ?? 0), 0);
          const open = storeLines.filter(({ product }) => !checked.includes(product.id)).length;
          return (
            <View key={storeId} style={{ gap: Spacing.two, marginTop: index ? Spacing.three : 0 }}>
              <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.row, backgroundColor: Colors.butter }}>
                <StoreBadge storeId={storeId} size="large" />
                <View style={{ flex: 1 }}>
                    <AppText weight="extrabold" size={17}>
                      {all.length > 1 ? `${storeStep(index, all.length, t)} ` : ''}{getStore(storeId).name}
                    </AppText>
                  <AppText size={12}>
                    {t(storeLines.length === 1 ? 'common.item' : 'common.items', { count: storeLines.length })} · {t('basket.approx', { price: formatEuro(sum) })}{open === 0 && storeLines.length ? ` · ${t('shop.checked')}` : ''}
                  </AppText>
                </View>
              </View>
              <ByCategory lines={storeLines} />
            </View>
          );
        }) : <ByCategory lines={lines} />}

        {withoutPrice.length ? (
          <View style={{ gap: Spacing.two, marginTop: Spacing.three }}>
            <AppText accessibilityRole="header" weight="extrabold" size={17}>{t('basket.priceUnknown')}</AppText>
            <ByCategory lines={withoutPrice} />
          </View>
        ) : null}

        <AppText size={11} color={Colors.textSecondary} style={{ marginTop: Spacing.two }}>
          {demo
            ? t('shop.estimatedDemo')
            : t('shop.estimated')}{' '}
          {t('shop.priceMayVary')}
        </AppText>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={{ backgroundColor: Colors.card, boxShadow: `0 -1px 0 ${Colors.divider}` }}>
        <View style={{ paddingTop: 12, paddingHorizontal: PAGE, paddingBottom: 12 }}>
          <Pressable
            accessibilityRole="button"
            onPress={onFinish}
            style={({ pressed }) => ({
              minHeight: 54,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: Spacing.four,
              borderRadius: Radius.pill,
              backgroundColor: pressed ? Colors.actionPressed : Colors.action,
            })}>
            <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ textAlign: 'center' }}>
              {done > 0 ? t('shop.finish', { count: done }) : t('shop.end')}
            </AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
