import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { BasketMenu, type BasketMenuItem } from '@/components/basket-menu';
import { BasketRow } from '@/components/basket-row';
import FavoritesScreen from '@/components/list-favorites';
import { PlusRequiredNote } from '@/components/plus-required';
import { ProductImage } from '@/components/product-image';
import { openShareSheet, ShareButton, ShareHintCard, SharedWith } from '@/components/shared-basket';
import { OfflineBanner } from '@/components/system-states';
import { AppText, ContentTitle, DisplayText, Icon, Kicker, MetaTag, ObservedDate, RoundButton, Segmented, StoreBadge, SupportingText, observationText } from '@/components/ui';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { listRoute } from '@/lib/cloud-lists';
import { isLargeFont } from '@/lib/font-scale';
import { coverageText, partialTotalLabel, planAlternatives, planHeadline, type ListPlan, type PlanAlternative, type PlanItem } from '@/lib/list-plan';
import { cheapestPrice, formatEuro, formatKm, scopedToNearby, type CartLine } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { showShareHint, useShareHintDismissed } from '@/lib/share-hint';
import { offerUndo } from '@/lib/undo';
import { knownProducts, useListPlan } from '@/lib/use-basket';
import { useReviewAfterShopping } from '@/lib/use-review-prompt';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Stand einer geleerten Liste, damit „Rückgängig“ ihn ein paar Sekunden lang zurückholen kann.
type ClearedList = { listId: string; name: string; lines: CartLine[]; checked: string[] };
// Festlegung 13.12.2026 für alle Plattformen: etwa 5 Sekunden.
const UNDO_MS = 5000;

// Zwischenüberschriften sitzen etwas näher am folgenden Inhalt.
const KICKER_GAP = { marginTop: 2, marginBottom: -4 };

// Hinweis bei Listen im Konto, nur mit Anlass (UX v3, Regel 4): wenn der Abgleich gerade nicht klappt.
function useSyncError(): boolean {
  const { activeList } = useAppState();
  const { syncStatus } = useFamily();
  return Boolean(activeList.shared && syncStatus[activeList.shared.listId]?.error);
}

function SyncLine() {
  const { t } = useLanguage();
  const router = useRouter();
  const { activeList } = useAppState();
  const { households, personalHouseholdId } = useFamily();
  const error = useSyncError();
  if (!error || !activeList.shared) return null;
  const personal = listRoute(activeList, personalHouseholdId) === 'personal';
  const household = personal ? undefined : households.find((item) => item.id === activeList.shared?.householdId);
  return (
    <Pressable
      // Führt zum Konto bzw. zur Gruppe; ohne bekannte Gruppe ist die Zeile nur Text.
      accessibilityRole={personal || household ? 'button' : 'text'}
      onPress={() => {
        if (personal) router.push('/konto');
        else if (household) router.push({ pathname: '/familie/[id]', params: { id: household.id } });
      }}
      style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, backgroundColor: Colors.warningSoft, borderRadius: Radius.pill, paddingHorizontal: Inset.compact, paddingVertical: Inset.stepperV }}>
      <Icon
        name={personal ? { ios: 'icloud.fill', android: 'cloud_done', web: 'cloud_done' } : { ios: 'person.2.fill', android: 'group', web: 'group' }}
        size={14}
        color={Colors.warning}
      />
      <AppText size={12} weight="semibold" color={Colors.warningText} style={{ flex: 1 }}>
        {t('basket.syncError')}
      </AppText>
    </Pressable>
  );
}

// Gruppe ohne Plus: nur die älteste gemeinsame Liste ist änderbar, diese hier nur lesbar.
function ReadOnlyNote() {
  const { t } = useLanguage();
  const { activeList } = useAppState();
  const { isReadOnly } = useFamily();
  return isReadOnly(activeList) ? <PlusRequiredNote text={t('product.readOnly')} /> : null;
}

type BasketView = 'liste' | 'favoriten';
const VIEW_OPTIONS: { value: BasketView; label: 'profile.shopping' | 'basket.favorites' }[] = [{ value: 'liste', label: 'profile.shopping' }, { value: 'favoriten', label: 'basket.favorites' }];

// Der Korbname ist gleichzeitig die Überschrift und der Einstieg in die Korbübersicht.
function ListHeader({ subtitle, view, onView, onMenu }: {
  subtitle: string; view: BasketView; onView: (view: BasketView) => void; onMenu: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const { activeList } = useAppState();
  const { households } = useFamily();
  const group = households.find((entry) => entry.id === activeList.shared?.householdId);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || isLargeFont(fontScale);
  return (
    <View style={{ gap: Spacing.two }}>
      <View testID="basket-header" style={{ flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'stretch' : 'flex-start', gap: Spacing.two }}>
        <View style={stacked ? undefined : { flex: 1, minWidth: 0 }}>
          <Pressable
            onPress={() => router.push('/listen')}
            accessibilityRole="button"
            accessibilityLabel={t('basket.switch', { name: group ? `${activeList.name}, ${group.name}` : activeList.name })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: TOUCH, alignSelf: 'flex-start', maxWidth: '100%' }}>
            <ContentTitle kind="sheetTitle" numberOfLines={stacked ? undefined : 2} style={{ color: Colors.primary, flexShrink: 1 }}>
              {activeList.emoji} {activeList.name}
            </ContentTitle>
            <Icon name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={18} color={Colors.primary} />
          </Pressable>
          <SupportingText>{group ? `${group.name} · ${subtitle}` : subtitle}</SupportingText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two }}>
          <ShareButton onPress={() => openShareSheet(activeList.id)} />
          <RoundButton icon={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }} label={t('basket.menu')} onPress={onMenu} />
        </View>
      </View>
      {view === 'liste' ? <SharedWith list={activeList} /> : null}
      <Segmented label={t('basket.view')} options={VIEW_OPTIONS.map((option) => ({ ...option, label: t(option.label) }))} value={view} onChange={onView} compact />
      {view === 'liste' ? (
        <>
          <SyncLine />
          <ReadOnlyNote />
        </>
      ) : null}
    </View>
  );
}

// Menü „…“: Bon scannen, Läden wählen, Karte; darunter, was den Korb leert.
function useBasketMenu(extra: readonly BasketMenuItem[] = []) {
  const { t } = useLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const main: BasketMenuItem[] = [
    { label: t('basket.scanReceipt'), icon: { ios: 'doc.text.viewfinder', android: 'receipt_long', web: 'receipt_long' }, onPress: () => router.push('/kassenbon') },
    { label: t('basket.pickStores'), icon: { ios: 'storefront', android: 'storefront', web: 'storefront' }, onPress: () => router.push('/marktvergleich') },
    { label: t('basket.map'), icon: { ios: 'map', android: 'map', web: 'map' }, onPress: () => router.push('/einstellungen/standort') },
  ];
  return {
    openMenu: () => setOpen(true),
    menu: <BasketMenu visible={open} onClose={() => setOpen(false)} groups={[main, extra]} />,
  };
}

// Butter-Leiste nach „Korb leeren“: kurz „Rückgängig“ anbieten.
function UndoBar({ cleared, onUndo }: { cleared: ClearedList; onUndo: () => void }) {
  const { t } = useLanguage();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingLeft: Spacing.four, paddingRight: 6, borderRadius: Radius.pill, backgroundColor: Colors.inverse }}>
      <AppText weight="bold" size={14} color={Colors.onInverse} style={{ flex: 1 }} numberOfLines={2}>
        {t('basket.cleared', { name: cleared.name })}
      </AppText>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={t('basket.restoreItems', { name: cleared.name })}
        style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : 'transparent' })}>
        <AppText weight="extrabold" size={14} color={Colors.butter}>{t('common.undo')}</AppText>
      </Pressable>
    </View>
  );
}

function EmptyCart({ onView, cleared, onUndo }: { onView: (view: BasketView) => void; cleared?: ClearedList; onUndo: () => void }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { favorites, addToCart, activeStoreIds, nearby, activeList } = useAppState();
  const { isReadOnly } = useFamily();
  const top = useAndroidInsets().top;
  const all = knownProducts();
  const { openMenu, menu } = useBasketMenu();
  const suggestions = isReadOnly(activeList) ? [] : favorites
    .map((id) => all.find((product) => product.id === id))
    .filter((product): product is Product => product !== undefined)
    .map((product) => scopedToNearby(product, nearby))
    .slice(0, 6);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three + top, gap: 12, paddingBottom: Spacing.six }}>
      <ListHeader subtitle={t('basket.emptyCount')} view="liste" onView={onView} onMenu={openMenu} />
      {menu}
      {cleared ? <UndoBar cleared={cleared} onUndo={onUndo} /> : null}
      <View style={{ gap: 10, paddingVertical: Spacing.four, paddingHorizontal: 18, borderRadius: Radius.xl, backgroundColor: Colors.butter }}>
        <ContentTitle>{t('basket.empty')}</ContentTitle>
        <SupportingText color={Colors.text}>
          {t('basket.emptyHelp')}
        </SupportingText>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/suche')}
            style={({ pressed }) => ({ minHeight: TOUCH, paddingHorizontal: 18, borderRadius: Radius.pill, justifyContent: 'center', backgroundColor: pressed ? Colors.actionPressed : Colors.action })}>
            <AppText weight="extrabold" size={15} color="#FFFFFF">{t('intro.searchProducts')}</AppText>
          </Pressable>
        </View>
      </View>

      {suggestions.length > 0 ? (
        <>
          <Kicker style={KICKER_GAP}>Aus deinen Favoriten</Kicker>
          <View style={{ gap: Spacing.two }}>
            {suggestions.map((product) => {
              const price = product.prices.length ? cheapestPrice(product, activeStoreIds) : undefined;
              const title = productTitle(product);
              return (
                <View key={product.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, borderRadius: Radius.row, backgroundColor: Colors.card }}>
                  <ProductImage product={product} thumbnail style={{ width: TOUCH, height: TOUCH, backgroundColor: Colors.card }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText weight="extrabold" size={14} numberOfLines={2}>{title} · {product.packageSize}</AppText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
                        {price ? `${t('product.priceFrom')} ${formatEuro(price.price)} · ${getChain(price.storeId).name}` : t('basket.noObservation')}
                      </AppText>
                      {price?.demo ? <MetaTag label="Demo" /> : null}
                      {price ? <ObservedDate observation={price} /> : null}
                    </View>
                  </View>
                  <Pressable
                    onPress={() => addToCart(product.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${title} in den Korb legen`}
                    style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, backgroundColor: pressed ? Colors.butter : Colors.butterSoft, alignItems: 'center', justifyContent: 'center' })}>
                    <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color={Colors.priceText} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

export default function ListScreen() {
  const { t } = useLanguage();
  const { replaceListContent } = useAppState();
  const [view, setView] = useState<BasketView>('liste');
  const [cleared, setCleared] = useState<ClearedList>();
  useReviewAfterShopping();

  // „Rückgängig“ verschwindet nach ein paar Sekunden.
  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => setCleared(undefined), UNDO_MS);
    return () => clearTimeout(timer);
  }, [cleared]);

  const onCleared = (snapshot: ClearedList) => {
    setCleared(snapshot);
    AccessibilityInfo.announceForAccessibility(t('basket.clearedAnnouncement', { name: snapshot.name }));
  };
  const onUndo = () => {
    if (!cleared) return;
    replaceListContent(cleared.listId, cleared.lines, cleared.checked);
    setCleared(undefined);
  };

  // Favoriten sind eine Ansicht im Tab „Korb“: die Zurück-Taste von Android führt zu „Einkauf“ zurück,
  // statt den Tab zu wechseln oder die App zu schließen. Nur solange der Tab sichtbar ist (über einer
  // geöffneten Produktseite schließt Zurück wie gewohnt die Produktseite).
  useFocusEffect(useCallback(() => {
    if (view !== 'favoriten') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setView('liste');
      return true;
    });
    return () => subscription.remove();
  }, [view]));

  if (view === 'favoriten') {
    return <FavoritesScreen header={<FavoritesHeader onView={setView} />} />;
  }
  return <CartScreen onView={setView} cleared={cleared} onCleared={onCleared} onUndo={onUndo} />;
}

function FavoritesHeader({ onView }: { onView: (view: BasketView) => void }) {
  const { t } = useLanguage();
  const { favorites } = useAppState();
  const { openMenu, menu } = useBasketMenu();
  return (
    <>
      <ListHeader subtitle={favorites.length === 1 ? t('basket.favoriteOne') : t('basket.favoriteCount', { count: favorites.length })} view="favoriten" onView={onView} onMenu={openMenu} />
      {menu}
    </>
  );
}

// Bei Aufteilung bleiben alle Namen lesbar. Die Logos dürfen auf schmalen Bildschirmen umbrechen.
function StoreLine({ storeIds }: { storeIds: StoreId[] }) {
  const { getStore } = useAppState();
  const single = storeIds.length === 1 ? getStore(storeIds[0]) : undefined;
  const names = storeIds.map((id) => getStore(id).name).join(' + ');
  const distance = single && Number.isFinite(single.distanceKm)
    ? formatKm(single.distanceKm)
    : undefined;
  if (!single) {
    return (
      <View style={{ gap: Spacing.one }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
        </View>
        <AppText weight="extrabold" size={16}>{names}</AppText>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <StoreBadge storeId={single.id} size="large" />
      <View style={{ flex: 1 }}>
        <AppText weight="extrabold" size={17} numberOfLines={2}>{names}</AppText>
        {distance ? <AppText size={12} color={Colors.textSecondary}>{distance}</AppText> : null}
      </View>
    </View>
  );
}

// Eine Alternative unter dem Ergebnis: Logo, Name, Lücke oder Ersparnis, rechts die Summe. Tippen wählt sie.
function AlternativeRow({ alternative, onPress }: { alternative: PlanAlternative; onPress: () => void }) {
  const { t } = useLanguage();
  const { getStore } = useAppState();
  const name = alternative.storeIds.map((id) => getStore(id).name).join(' + ');
  const saving = alternative.saving !== undefined && alternative.saving > 0.004 ? alternative.saving : undefined;
  const note = saving !== undefined
    ? t('basket.saves', { price: formatEuro(saving) })
    : alternative.missingCount > 0
      ? alternative.missingCount === 1 ? t('basket.missingOne') : t('basket.missingMany', { count: alternative.missingCount })
      : undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, note, t('basket.approx', { price: formatEuro(alternative.total) })].filter(Boolean).join(', ')}
      accessibilityHint={t('basket.alternative')}
      style={({ pressed }) => ({
        minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 10,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.checkRing, opacity: pressed ? 0.7 : 1,
      })}>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {alternative.storeIds.map((id) => <StoreBadge key={id} storeId={id} />)}
      </View>
      <View style={{ flex: 1 }}>
        <AppText weight="bold" size={14} numberOfLines={1}>{name}</AppText>
        {note ? <AppText size={12} weight={saving !== undefined ? 'bold' : 'regular'} color={saving !== undefined ? Colors.greenDark : Colors.textSecondary}>{note}</AppText> : null}
      </View>
      <AppText weight="extrabold" size={14}>{formatEuro(alternative.total)}</AppText>
    </Pressable>
  );
}

// Ein Laden oder der beste Preis je Artikel. Der Hauptknopf startet den gerade sichtbaren Plan.
const SHOPPING_STRATEGIES = [
  { value: 'single', label: 'basket.singleStore' },
  { value: 'cheapest', label: 'basket.bestItem' },
] as const;

function AnswerCard({ plan, loading, nameOf }: { plan: ListPlan; loading: boolean; nameOf: (id: string) => string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { getStore, setPlanChoice } = useAppState();
  const card = { gap: Spacing.three, paddingVertical: Spacing.four, paddingHorizontal: 18, borderRadius: Radius.xl, backgroundColor: Colors.butter } as const;

  if (loading) {
    return (
      <View style={[card, { flexDirection: 'row', alignItems: 'center' }]} accessibilityLiveRegion="polite">
        <ActivityIndicator color={Colors.text} />
        <AppText weight="bold" size={15}>{t('basket.loadPrices')}</AppText>
      </View>
    );
  }

  const split = plan.mode === 'split';
  const names = plan.storeIds.map((id) => getStore(id).name).join(' + ');
  const startLabel = !plan.storeIds.length ? t('basket.shop') : split ? t('basket.shopSplit', { count: plan.storeIds.length }) : t('basket.shopAt', { names });
  const start = (
    <Pressable
      onPress={() => router.push('/einkaufsmodus')}
      accessibilityRole="button"
      accessibilityLabel={startLabel}
      style={({ pressed }) => ({
        minHeight: 50, borderRadius: Radius.pill, paddingHorizontal: Spacing.four,
        alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? Colors.actionPressed : Colors.action,
      })}>
      <AppText weight="extrabold" size={16} color="#FFFFFF">{t('basket.shop')}</AppText>
    </Pressable>
  );

  if (!plan.storeIds.length) {
    return (
      <View style={card}>
        <View style={{ gap: 4 }}>
          <AppText weight="extrabold" size={16}>{t('basket.noPrices')}</AppText>
          <SupportingText color={Colors.text}>{t('basket.noPricesHelp')}</SupportingText>
        </View>
        {start}
      </View>
    );
  }

  const lead = planHeadline(plan, t);
  const coverage = partialTotalLabel(plan, t) ?? t('basket.pricedCount', { count: plan.pricedCount, total: plan.items.length });
  const missing = !split && !plan.pricePerItem && !plan.completeMarkets.length
    ? t('basket.noCompleteStore')
    : plan.missingProductIds.length === 1 ? coverageText(plan, nameOf, t) : undefined;
  const alternatives = plan.pricePerItem ? [] : planAlternatives(plan);
  const reset = plan.choice.kind === 'store' || plan.choice.kind === 'split' || plan.choice.kind === 'split3';
  const strategy = plan.pricePerItem ? 'cheapest' : split ? 'limited' : 'single';
  const oldest = plan.items.reduce<PlanItem['observation']>((current, { observation }) =>
    observation && (!current || observation.observedAt < current.observedAt) ? observation : current, undefined);

  return (
    <View style={card}>
      <Segmented label={t('basket.strategy')} options={SHOPPING_STRATEGIES.map((option) => ({
          ...option, label: t(option.label),
        }))} value={strategy}
        onChange={(kind) => { if (kind !== 'limited') setPlanChoice({ kind }); }} />
      <View accessible accessibilityLabel={`${lead}: ${names}, ${t('basket.approx', { price: formatEuro(plan.total) })}, ${coverage}${missing ? `. ${missing}` : ''}${oldest ? `. ${observationText(oldest, t)}` : ''}.`} style={{ gap: 6 }}>
        {plan.pricePerItem && plan.storeIds.length === 1 ? null : <Kicker>{lead}</Kicker>}
        <StoreLine storeIds={plan.storeIds} />
        {/* Summe in eigener Zeile; bei Lücken ist sie nur ein Teil des Korbs. */}
        <View testID="plan-total">
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one }}>
            <AppText size={13} weight="bold">{t('basket.approxPrefix')}</AppText>
            <DisplayText size={30} style={{ lineHeight: 34 }}>{formatEuro(plan.total)}</DisplayText>
          </View>
          <AppText size={12} weight="bold" color={Colors.textSecondary}>{coverage}</AppText>
          {oldest ? <ObservedDate observation={oldest} style={{ alignSelf: 'flex-end' }} /> : null}
        </View>
        {missing ? <SupportingText weight="bold" color={Colors.warningText}>{missing}</SupportingText> : null}
      </View>
      {alternatives.length || reset ? (
        <View>
          {alternatives.map((alternative) => (
            <AlternativeRow key={alternative.key} alternative={alternative} onPress={() => setPlanChoice(alternative.choice)} />
          ))}
          {reset ? (
            <Pressable onPress={() => setPlanChoice({ kind: 'auto' })} accessibilityRole="button" accessibilityHint={t('basket.autoHint')}
              style={{ minHeight: TOUCH, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.checkRing }}>
              <AppText weight="bold" size={13} color={Colors.primary}>{t('basket.automatic')}</AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {start}
    </View>
  );
}

function CartScreen({ onView, cleared, onCleared, onUndo }: {
  onView: (view: BasketView) => void;
  cleared?: ClearedList;
  onCleared: (snapshot: ClearedList) => void;
  onUndo: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const { cart, checked, clearChecked, clearList, activeList, setQuantity, replaceListContent, priceData } = useAppState();
  const { itemMeta, memberName, session, isReadOnly, personalHouseholdId } = useFamily();
  const readOnly = isReadOnly(activeList);
  const syncError = useSyncError();
  const hintDismissed = useShareHintDismissed();
  const { plan, products, loading } = useListPlan();
  const top = useAndroidInsets().top;
  const meta = activeList.shared ? itemMeta[activeList.shared.listId] : undefined;

  // Ohne Nachfrage, danach kurz „Rückgängig“ (Festlegung 13.12.2026). Gemeinsame Listen werden für alle geleert.
  const clearNow = () => {
    onCleared({ listId: activeList.id, name: activeList.name, lines: activeList.lines, checked: activeList.checked });
    clearList(activeList.id);
  };
  const extra: BasketMenuItem[] = readOnly ? [] : [
    ...(checked.length ? [{ label: t('basket.clearChecked', { count: checked.length }), icon: { ios: 'checkmark.circle', android: 'done_all', web: 'done_all' }, onPress: clearChecked } as const] : []),
    { label: t('basket.clear'), icon: { ios: 'trash', android: 'delete', web: 'delete' }, onPress: clearNow, danger: true },
  ];
  const { openMenu, menu } = useBasketMenu(extra);

  // Bei gemeinsamen Körben klein „von Anna“: wer etwas hinzugefügt bzw. abgehakt hat (nicht man selbst).
  const personLabel = (entry: { addedBy: string | null; checkedBy: string | null } | undefined, isChecked: boolean) => {
    const userId = isChecked ? entry?.checkedBy : entry?.addedBy;
    if (!userId || userId === session?.user.id) return '';
    const name = memberName(userId);
    return name ? t('basket.byPerson', { name }) : '';
  };

  if (cart.length === 0 || !plan) {
    return <EmptyCart onView={onView} cleared={cleared?.listId === activeList.id ? cleared : undefined} onUndo={onUndo} />;
  }

  // Wischen oder „−“ bei 1: sofort weg, danach kurz „Rückgängig“ (gleiche Regel wie „Korb leeren“).
  const remove = (item: PlanItem) => {
    const snapshot = { listId: activeList.id, lines: activeList.lines, checked: activeList.checked };
    setQuantity(item.productId, 0);
    offerUndo({
      text: t('basket.removed', { name: item.product ? productTitle(item.product) : t('basket.genericItem') }),
      undo: () => replaceListContent(snapshot.listId, snapshot.lines, snapshot.checked),
    });
  };
  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? productTitle(product) : t('basket.genericItemDative');
  };
  // „4 Artikel“ zählt Zeilen, nicht Packungen.
  const subtitle = t(cart.length === 1 ? 'common.item' : 'common.items', { count: cart.length });
  const waitingForPrices = priceData.kind === 'demo' && priceData.reloading && !priceData.loadedAt;
  const loadingPlan = (waitingForPrices || loading) && !plan.storeIds.length;
  const demo = !loadingPlan && plan.items.some((item) => (item.observation ?? item.elsewhere)?.demo);
  // Einmalige Hinweis-Karte „Zusammen einkaufen?“ (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“).
  const shareHint = showShareHint({
    itemCount: cart.length,
    shared: listRoute(activeList, personalHouseholdId) === 'group',
    dismissed: hintDismissed,
    otherHint: syncError || readOnly,
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      // Unten Platz für die schwebende Tab-Leiste.
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three + top, gap: Spacing.four, paddingBottom: 120 }}>
      <ListHeader subtitle={subtitle} view="liste" onView={onView} onMenu={openMenu} />
      {menu}
      {waitingForPrices && loadingPlan ? null : <OfflineBanner />}
      <AnswerCard plan={plan} loading={loadingPlan} nameOf={nameOf} />
      {shareHint ? <ShareHintCard onInvite={() => openShareSheet(activeList.id, true)} /> : null}

      <View style={{ gap: Spacing.two }}>
        {plan.items.map((item) => (
          <BasketRow key={item.productId} item={item} plan={plan} readOnly={readOnly} onRemove={remove}
            person={personLabel(meta?.[item.productId], checked.includes(item.productId))} />
        ))}
        {readOnly ? null : (
          <Pressable
            onPress={() => router.navigate('/suche')}
            accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}>
            <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color={Colors.primary} />
            <AppText weight="extrabold" size={14} color={Colors.primary}>{t('basket.addItems')}</AppText>
          </Pressable>
        )}
      </View>

      <AppText size={11} color={Colors.textSecondary}>
        {demo ? t('basket.demoPrices') + ' ' : ''}
        {t('basket.totalsEstimate')}
      </AppText>
    </ScrollView>
  );
}
