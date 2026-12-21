import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { Translate } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/language';

import { SharedWith } from '@/components/shared-basket';
import { AppText, Card, ContentTitle, DisplayText, StoreBadge, SupportingText } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { partialTotalLabel, planForList, planHeadline, type ListPlan } from '@/lib/list-plan';
import { formatEuro } from '@/lib/pricing';
import { useListPlan, usePricedProducts } from '@/lib/use-basket';
import { useAppState, type ShoppingList } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';

// Höchstens so viele gespeicherte Körbe auf Start (docs/UX_V3_EINFACH.md, „Start“ Punkt 2).
export const HOME_SAVED_BASKETS = 2;

// „Am günstigsten bei Lidl“, „Die meisten Artikel bei Rewe“, „Auf zwei Märkte aufgeteilt: Lidl + Aldi“.
function planLine(plan: ListPlan, nameOf: (id: ListPlan['storeIds'][number]) => string, t: Translate): string {
  const names = plan.storeIds.map(nameOf).join(' + ');
  const headline = planHeadline(plan, t);
  if (plan.mode === 'split' || plan.pricePerItem || plan.choice.kind === 'store') return `${headline}: ${names}`;
  return plan.complete ? t('basket.bestAt', { lead: headline, stores: names }) : `${headline} ${names}`;
}

// „Dein Korb“ auf Start: der aktuelle Korb mit dem günstigsten Laden und dem Hauptknopf „Einkaufen“, darunter bis zu
// zwei gespeicherte Körbe (ein Tipp macht ihn zum aktuellen Korb). Ohne Korb eine Zeile mit einem Knopf.
export function HomeBasket() {
  const { t } = useLanguage();
  const { cart, lists, activeListId } = useAppState();
  const saved = lists.filter((list) => list.id !== activeListId && list.lines.length > 0).slice(0, HOME_SAVED_BASKETS);
  return (
    <View style={{ paddingHorizontal: PAGE, gap: Spacing.three }}>
      <ContentTitle>{t('basket.yours')}</ContentTitle>
      {cart.length ? <CurrentBasket /> : saved.length ? null : <EmptyBasket />}
      {saved.length ? <SavedBaskets lists={saved} /> : null}
    </View>
  );
}

function CurrentBasket() {
  const { t } = useLanguage();
  const router = useRouter();
  const { cart, getStore, lists, activeListId } = useAppState();
  // Geteilter Korb: „Gemeinsam mit Anna“ wie im Korb-Kopf (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“).
  const shared = lists.find((list) => list.id === activeListId)?.shared;
  const { plan, loading } = useListPlan();
  const count = t(cart.length === 1 ? 'common.item' : 'common.items', { count: cart.length });
  const priced = !loading && plan && plan.storeIds.length > 0;
  const partial = priced ? partialTotalLabel(plan, t) : undefined;
  const line = loading ? t('basket.loadingPrices') : priced ? planLine(plan, (id) => getStore(id).name, t) : t('basket.pricesMissing');
  return (
    <Card style={{ gap: Spacing.three }}>
      <Pressable
        onPress={() => router.navigate('/warenkorb')}
        accessibilityRole="button"
        accessibilityLabel={`${t('basket.yours')}, ${count}. ${line}${priced ? `, ${t('basket.approx', { price: formatEuro(plan.total) })}` : ''}${partial ? `, ${partial}` : ''}`}
        accessibilityHint={t('basket.openHome')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, opacity: pressed ? 0.7 : 1 })}>
        {priced && plan.storeIds.length === 1 ? (
          <StoreBadge storeId={plan.storeIds[0]} size="large" />
        ) : loading ? <ActivityIndicator color={Colors.text} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <SupportingText>{count}</SupportingText>
          <AppText weight="extrabold" size={16} numberOfLines={2}>{line}</AppText>
        </View>
        {priced ? <DisplayText size={24}>{formatEuro(plan.total)}</DisplayText> : null}
      </Pressable>
      {partial ? <SupportingText weight="bold">{partial}</SupportingText> : null}
      {shared ? <SharedWith list={{ shared }} surface={Colors.card} /> : null}
      <Pressable
        onPress={() => router.push('/einkaufsmodus')}
        accessibilityRole="button"
        style={({ pressed }) => ({
          minHeight: 50, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center',
          backgroundColor: pressed ? Colors.actionPressed : Colors.action,
        })}>
        <AppText weight="extrabold" size={16} color="#FFFFFF">{t('basket.shop')}</AppText>
      </Pressable>
    </Card>
  );
}

// Vorschau aus denselben Produkten, Märkten und derselben Marktwahl wie beim Öffnen des Korbs.
function SavedBaskets({ lists }: { lists: ShoppingList[] }) {
  return (
    <View style={{ gap: Spacing.two }}>
      {lists.map((list) => <SavedBasket key={list.id} list={list} />)}
    </View>
  );
}

function SavedBasket({ list }: { list: ShoppingList }) {
  const { t } = useLanguage();
  // Der Hook bleibt an die Navigation dieses Screens gebunden, auch bei einem Android-Deep-Link.
  const router = useRouter();
  const { activeStoreIds, getStore, planChoices, setActiveList } = useAppState();
  const { active: plus } = usePlus();
  const { products, loading } = usePricedProducts(list.lines.map((line) => line.productId));
  const plan = planForList(list.lines, products, activeStoreIds, planChoices?.[list.id], { threeMarkets: plus });
  const priced = !loading && plan && plan.storeIds.length > 0;
  const partial = priced ? partialTotalLabel(plan, t) : undefined;
  const line = loading ? t('basket.loadingPrices') : priced
    ? `${planLine(plan, (id) => getStore(id).name, t)} · ${formatEuro(plan.total)}` : t('basket.noPrices');
  return (
    <Pressable
      onPress={() => {
        setActiveList(list.id);
        router.navigate('/warenkorb');
      }}
      accessibilityRole="button"
      accessibilityLabel={`${list.name}, ${line}${partial ? `, ${partial}` : ''}`}
      accessibilityHint={t('basket.activate')}
      style={({ pressed }) => ({
        minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.four,
        paddingVertical: 10, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border,
        backgroundColor: pressed ? Colors.butterSoft : Colors.card,
      })}>
      <AppText size={22}>{list.emoji}</AppText>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="extrabold" size={15}>{list.name}</AppText>
        <SupportingText>{line}</SupportingText>
        {partial ? <SupportingText weight="bold">{partial}</SupportingText> : null}
      </View>
    </Pressable>
  );
}

function EmptyBasket() {
  const { t } = useLanguage();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, paddingLeft: Spacing.four,
      borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
      <AppText weight="bold" size={15} style={{ flex: 1 }}>{t('basket.first')}</AppText>
      <Pressable
        onPress={() => router.navigate('/suche')}
        accessibilityRole="button"
        style={({ pressed }) => ({
          minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 18, borderRadius: Radius.pill,
          backgroundColor: pressed ? Colors.actionPressed : Colors.action,
        })}>
        <AppText weight="extrabold" size={15} color="#FFFFFF">{t('basket.findItems')}</AppText>
      </Pressable>
    </View>
  );
}
