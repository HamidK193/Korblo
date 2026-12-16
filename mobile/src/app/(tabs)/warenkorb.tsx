import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import FavoritesScreen from '@/components/list-favorites';
import { PlusRequiredNote } from '@/components/plus-required';
import { ProductImage } from '@/components/product-image';
import { AppText, CheckCircle, ContentTitle, DisplayText, Icon, Kicker, MetaTag, observationText, ObservedDate, RoundButton, Segmented, StoreBadge, SupportingText } from '@/components/ui';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { isLargeFont } from '@/lib/font-scale';
import { listRoute } from '@/lib/cloud-lists';
import { READ_ONLY_LIST_TEXT } from '@/lib/family';
import { coverageText, partialTotalLabel, planHeadline, type ListPlan, type PlanItem } from '@/lib/list-plan';
import { cheapestPrice, formatEuro, formatKm, scopedToNearby, type CartLine } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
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

// Haeufige Artikel als Vorschlag fuer eine leere Liste.
const STAPLES = ['milk_15', 'butter_250', 'bananas_1kg', 'pasta_500', 'eggs_10'];

// Hinweis bei Listen im Konto: eigene Liste (App und Website) bzw. Gruppe, dazu der letzte Abgleich.
function SyncLine() {
  const { activeList } = useAppState();
  const { households, syncStatus, personalHouseholdId } = useFamily();
  if (!activeList.shared) return null;
  const personal = listRoute(activeList, personalHouseholdId) === 'personal';
  const household = personal ? undefined : households.find((item) => item.id === activeList.shared?.householdId);
  const status = syncStatus[activeList.shared.listId];
  const time = status?.syncedAt ? new Date(status.syncedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : undefined;
  const synced = time ? ` · synchronisiert ${time}` : '';
  return (
    <Pressable
      // Führt zum Konto bzw. zur Gruppe; ohne bekannte Gruppe ist die Zeile nur Text.
      accessibilityRole={personal || household ? 'button' : 'text'}
      onPress={() => {
        if (personal) router.push('/konto');
        else if (household) router.push({ pathname: '/familie/[id]', params: { id: household.id } });
      }}
      style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, backgroundColor: status?.error ? Colors.warningSoft : Colors.greenSoft, borderRadius: Radius.pill, paddingHorizontal: Inset.compact, paddingVertical: Inset.stepperV }}>
      <Icon
        name={personal ? { ios: 'icloud.fill', android: 'cloud_done', web: 'cloud_done' } : { ios: 'person.2.fill', android: 'group', web: 'group' }}
        size={14}
        color={status?.error ? Colors.warning : Colors.green}
      />
      <AppText size={12} weight="semibold" color={status?.error ? Colors.warningText : Colors.green} style={{ flex: 1 }}>
        {status?.error
          ? 'Abgleich gerade nicht möglich – Änderungen werden nachgeholt'
          : personal
            ? `In deinem Konto${synced}`
            : `Gemeinsam mit ${household ? `${household.emoji} ${household.name}` : 'deiner Gruppe'}${synced}`}
      </AppText>
    </Pressable>
  );
}

// Gruppe ohne Plus: nur die älteste gemeinsame Liste ist änderbar, diese hier nur lesbar.
function ReadOnlyNote() {
  const { activeList } = useAppState();
  const { isReadOnly } = useFamily();
  return isReadOnly(activeList) ? <PlusRequiredNote text={READ_ONLY_LIST_TEXT} /> : null;
}

type BasketView = 'liste' | 'favoriten';
const VIEW_OPTIONS: { value: BasketView; label: string }[] = [{ value: 'liste', label: 'Einkauf' }, { value: 'favoriten', label: 'Favoriten' }];

// Kopf wie im Konzept: „Korb ˅“ (Körbe wechseln) und „Korb teilen“, darunter der Umschalter
// „Einkauf · Favoriten“. Der Korbname steht nur bei mehr als einem Korb da.
function ListHeader({ subtitle, subtitleLabel = subtitle, view, onView }: {
  subtitle: string; subtitleLabel?: string; view: BasketView; onView: (view: BasketView) => void;
}) {
  const { activeList, lists } = useAppState();
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <Pressable
          onPress={() => router.push('/listen')}
          accessibilityRole="button"
          accessibilityLabel={`Korb: ${activeList.name}. ${subtitleLabel}`}
          accessibilityHint="Körbe wechseln oder neu anlegen"
          style={({ pressed }) => ({ flex: 1, minHeight: TOUCH, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <ContentTitle kind="screenTitle" accessibilityRole="text">Korb</ContentTitle>
            <Icon name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={14} color={Colors.textSecondary} />
          </View>
          <SupportingText>
            {lists.length > 1 ? `${activeList.emoji} ${activeList.name} · ` : ''}{subtitle}
          </SupportingText>
        </Pressable>
        <RoundButton
          icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
          label="Korb teilen"
          onPress={() => router.push({ pathname: '/liste-teilen/[id]', params: { id: activeList.id } })}
        />
      </View>
      <Segmented label="Ansicht im Korb" options={VIEW_OPTIONS} value={view} onChange={onView} />
      {view === 'liste' ? (
        <>
          <SyncLine />
          <ReadOnlyNote />
        </>
      ) : null}
    </View>
  );
}

// Leere Ansicht in einer Butter-Karte, statt Platzhaltertext.
function EmptyNote({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ gap: 4, padding: Spacing.four, borderRadius: Radius.panel, backgroundColor: Colors.butterSoft }}>
      <AppText weight="extrabold" size={15}>{title}</AppText>
      <SupportingText>{text}</SupportingText>
    </View>
  );
}

// Butter-Leiste nach „Korb leeren“: kurz „Rückgängig“ anbieten.
function UndoBar({ cleared, onUndo }: { cleared: ClearedList; onUndo: () => void }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingLeft: Spacing.four, paddingRight: 6, borderRadius: Radius.pill, backgroundColor: Colors.inverse }}>
      <AppText weight="bold" size={14} color={Colors.onInverse} style={{ flex: 1 }} numberOfLines={2}>
        „{cleared.name}“ geleert
      </AppText>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={`Rückgängig: Artikel in „${cleared.name}“ wiederherstellen`}
        style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : 'transparent' })}>
        <AppText weight="extrabold" size={14} color={Colors.butter}>Rückgängig</AppText>
      </Pressable>
    </View>
  );
}

function EmptyCart({ onView, cleared, onUndo }: { onView: (view: BasketView) => void; cleared?: ClearedList; onUndo: () => void }) {
  const { favorites, addToCart, activeStoreIds, nearby, activeList } = useAppState();
  const { isReadOnly } = useFamily();
  const top = useAndroidInsets().top;
  const all = knownProducts();
  const suggestions = isReadOnly(activeList) ? [] : [...new Set([...favorites, ...STAPLES])]
    .map((id) => all.find((product) => product.id === id))
    .filter((product): product is Product => product !== undefined)
    .map((product) => scopedToNearby(product, nearby))
    .slice(0, 6);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three + top, gap: 12, paddingBottom: Spacing.six }}>
      <ListHeader subtitle="Noch keine Artikel" view="liste" onView={onView} />
      {cleared ? <UndoBar cleared={cleared} onUndo={onUndo} /> : null}
      <View style={{ gap: 10, paddingVertical: Spacing.four, paddingHorizontal: 18, borderRadius: Radius.xl, backgroundColor: Colors.butter }}>
        <ContentTitle>Dein Korb ist leer</ContentTitle>
        <SupportingText color={Colors.text}>
          Füge Artikel hinzu – Korblo vergleicht deinen Einkauf über deine Märkte und zeigt, wo er am günstigsten ist.
        </SupportingText>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/suche')}
            style={({ pressed }) => ({ minHeight: TOUCH, paddingHorizontal: 18, borderRadius: Radius.pill, justifyContent: 'center', backgroundColor: pressed ? Colors.actionPressed : Colors.action })}>
            <AppText weight="extrabold" size={15} color="#FFFFFF">Artikel suchen</AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/scanner')}
            style={({ pressed }) => ({ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, borderRadius: Radius.pill, borderWidth: 2, borderColor: Colors.text, backgroundColor: pressed ? Colors.butterSoft : Colors.card })}>
            <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={18} />
            <AppText weight="extrabold" size={15}>Scannen</AppText>
          </Pressable>
        </View>
      </View>

      {suggestions.length > 0 ? (
        <>
          <Kicker style={KICKER_GAP}>Vorschläge</Kicker>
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
                        {price ? `ab ${formatEuro(price.price)} · ${getChain(price.storeId).name}` : 'Noch keine Preisbeobachtung'}
                        {favorites.includes(product.id) ? ' · Favorit' : ''}
                      </AppText>
                      {/* Vorschläge mischen Demo- und echte Preise: Demo-Preise sind markiert. */}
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
    AccessibilityInfo.announceForAccessibility(`„${snapshot.name}“ geleert. Rückgängig ist kurz möglich.`);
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
  const { favorites } = useAppState();
  return <ListHeader subtitle={favorites.length === 1 ? '1 Favorit' : `${favorites.length} Favoriten`} view="favoriten" onView={onView} />;
}

// Ein Markt (oder zwei) mit Logo, Name und Entfernung, über die volle Breite der Karte.
function StoreLine({ storeIds }: { storeIds: StoreId[] }) {
  const { getStore } = useAppState();
  const single = storeIds.length === 1 ? getStore(storeIds[0]) : undefined;
  const distance = single && Number.isFinite(single.distanceKm)
    ? formatKm(single.distanceKm)
    : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {storeIds.map((id) => <StoreBadge key={id} storeId={id} size="large" />)}
      </View>
      <View style={{ flex: 1 }}>
        <AppText weight="extrabold" size={17} numberOfLines={2}>{storeIds.map((id) => getStore(id).name).join(' + ')}</AppText>
        {distance ? <AppText size={12} color={Colors.textSecondary}>{distance}</AppText> : null}
      </View>
    </View>
  );
}

// Die eine Antwort oben: wo der Einkauf am günstigsten ist, wie vollständig, und los. In Zeilen statt
// nebeneinander (Markt oben, Summe darunter), damit nichts bricht, auch mit großer Schrift.
function AnswerCard({ plan, loading, nameOf }: { plan: ListPlan; loading: boolean; nameOf: (id: string) => string }) {
  const { getStore, setPlanChoice } = useAppState();
  const { fontScale } = useWindowDimensions();
  const card = { gap: 8, paddingVertical: 14, paddingHorizontal: Spacing.four, borderRadius: Radius.xl, backgroundColor: Colors.butter } as const;

  if (loading) {
    return (
      <View style={[card, { flexDirection: 'row', alignItems: 'center' }]} accessibilityLiveRegion="polite">
        <ActivityIndicator color={Colors.text} />
        <AppText weight="bold" size={15}>Preise werden geladen …</AppText>
      </View>
    );
  }
  if (!plan.storeIds.length) {
    return (
      <EmptyNote title="Noch keine Preise" text="Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor. Sobald es welche gibt, siehst du hier, wo dein Einkauf am günstigsten ist." />
    );
  }

  const split = plan.mode === 'split';
  // Fehlen Artikel, ist der Markt nicht „am günstigsten“, sondern der mit den meisten Artikeln (X4).
  const lead = planHeadline(plan);
  const partial = partialTotalLabel(plan);
  const names = plan.storeIds.map((id) => getStore(id).name).join(' + ');
  const coverage = coverageText(plan, nameOf);
  const runnerUp = plan.runnerUp
    ? plan.runnerUp.difference > 0.004
      ? `${getStore(plan.runnerUp.storeId).name} wäre ${formatEuro(plan.runnerUp.difference)} teurer`
      : plan.runnerUp.difference < -0.004
        ? `${getStore(plan.runnerUp.storeId).name} wäre ${formatEuro(-plan.runnerUp.difference)} günstiger`
        : `${getStore(plan.runnerUp.storeId).name} kostet gleich viel`
    : split && plan.storeIds.length === 3 && plan.three
      ? plan.three.saving > 0.004
        ? `${formatEuro(plan.three.saving)} günstiger als ein Markt, dafür drei Wege`
        : plan.three.extraSaving > 0.004
          ? `${formatEuro(plan.three.extraSaving)} günstiger als zwei Märkte, dafür drei Wege`
          : 'Erst drei Märkte haben alles, dafür drei Wege'
      : split && plan.split
        ? `${formatEuro(plan.split.saving)} günstiger als ein Markt, dafür zwei Wege`
        : undefined;
  const startLabel = split ? `Einkaufen in ${plan.storeIds.length} Märkten` : `Einkaufen bei ${names}`;
  const compact = isLargeFont(fontScale);
  const compareLink = (
    <Pressable onPress={() => router.push('/marktvergleich')} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
      <AppText weight="extrabold" size={14} color={Colors.priceText}>Märkte vergleichen ›</AppText>
    </Pressable>
  );

  return (
    <View style={card}>
      <View accessible accessibilityLabel={`${lead}: ${names}, ca. ${formatEuro(plan.total)}${partial ? `, ${partial}` : ''}. ${coverage}.${runnerUp ? ` ${runnerUp}.` : ''}`} style={{ gap: 6 }}>
        <Kicker>{lead}</Kicker>
        <StoreLine storeIds={plan.storeIds} />
        {/* Summe in eigener Zeile; bei Lücken ist sie nur ein Teil des Korbs. */}
        <View testID="plan-total">
          <DisplayText size={30} style={{ lineHeight: 34 }}>{formatEuro(plan.total)}</DisplayText>
          {partial ? <AppText size={12} weight="bold" color={Colors.textSecondary}>{partial}</AppText> : null}
        </View>
        <View style={{ gap: 2 }}>
          <SupportingText weight={plan.complete ? 'regular' : 'bold'} color={plan.complete ? Colors.text : Colors.warningText}>{coverage}</SupportingText>
          {runnerUp ? <SupportingText color={Colors.text}>{runnerUp}</SupportingText> : null}
        </View>
      </View>
      {/* Große Schrift: Knopf kurz („Einkaufen“, der Markt steht darüber) und „Märkte vergleichen“ daneben, damit die
          Karte nicht den ganzen ersten Bildschirm füllt (Rundgang 0.0.11). Reicht die Breite nicht, bricht die Zeile um. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.three }}>
        <Pressable
          onPress={() => router.push('/einkaufsmodus')}
          accessibilityRole="button"
          accessibilityLabel={startLabel}
          style={({ pressed }) => ({
            flexGrow: 1, flexBasis: compact ? undefined : '100%', minHeight: 50, marginTop: 2, borderRadius: Radius.pill, paddingHorizontal: Spacing.four,
            alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? Colors.actionPressed : Colors.action,
          })}>
          <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ textAlign: 'center' }}>{compact ? 'Einkaufen' : startLabel}</AppText>
        </Pressable>
        {compact ? compareLink : null}
      </View>
      {!compact || plan.chosen ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: Spacing.three, marginVertical: -4 }}>
          {compact ? null : compareLink}
          {plan.chosen ? (
            <Pressable onPress={() => setPlanChoice({ kind: 'auto' })} accessibilityRole="button" accessibilityHint="Nimmt wieder automatisch den günstigsten Markt"
              style={{ minHeight: TOUCH, justifyContent: 'center' }}>
              <AppText weight="bold" size={13} color={Colors.textSecondary}>{split ? 'Nur ein Markt' : 'Günstigsten nehmen'}</AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <SplitTip plan={plan} />
    </View>
  );
}

// Leiser Vorschlag, wenn zwei Märkte spürbar sparen (ab SPLIT_TIP_MIN); mit Plus nennt er drei Märkte,
// wenn sie sich lohnen.
function SplitTip({ plan }: { plan: ListPlan }) {
  const { getStore, setPlanChoice } = useAppState();
  const tip = plan.threeTip ?? plan.splitTip;
  if (!tip) return null;
  const three = plan.threeTip !== undefined;
  const names = tip.storeIds.map((id) => getStore(id).name).join(' + ');
  return (
    <Pressable
      onPress={() => setPlanChoice({ kind: three ? 'split3' : 'split' })}
      accessibilityRole="button"
      accessibilityLabel={`Tipp: ${names} sparen ${formatEuro(tip.saving)} mehr`}
      accessibilityHint={`Teilt deinen Einkauf auf diese ${three ? 'drei' : 'zwei'} Märkte auf`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH, paddingHorizontal: Spacing.four, borderRadius: Radius.pill, backgroundColor: Colors.greenSoft, opacity: pressed ? 0.8 : 1 })}>
      <Icon name={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }} size={18} color={Colors.green} />
      <AppText weight="bold" size={14} color={Colors.greenDark} style={{ flex: 1 }}>Tipp: {names} sparen {formatEuro(tip.saving)} mehr</AppText>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={14} color={Colors.green} />
    </Pressable>
  );
}

// Eine Zeile der Liste: abhaken links, Tippen öffnet Menge und Preise.
function ItemRow({ item, plan, person, readOnly }: { item: PlanItem; plan: ListPlan; person: string; readOnly: boolean }) {
  const { checked, toggleChecked, getStore } = useAppState();
  const product = item.product;
  if (!product) return null;
  const title = productTitle(product);
  const isChecked = checked.includes(product.id);
  const observation = item.observation;
  const planStore = plan.storeIds[0];
  // Darunter: der Artikel im Markt („Lidl: Combino Spaghetti“); bei zwei Märkten immer mit Markt.
  const storeName = item.storeId ? getStore(item.storeId).name : undefined;
  const detail = observation
    ? plan.mode === 'split'
      ? [storeName, observation.offerName].filter(Boolean).join(': ')
      : observation.offerName ?? (item.quantity > 1 ? `je ${formatEuro(observation.price)}` : undefined)
    : item.elsewhere
      ? `${planStore && plan.mode === 'store' ? `Bei ${getStore(planStore).name} kein Preis` : 'Kein Preis'} · ${getStore(item.elsewhere.storeId).name} ${formatEuro(item.elsewhere.price)}`
      : 'Noch keine Preisbeobachtung';
  const dated = observation ?? item.elsewhere;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: Radius.row, backgroundColor: Colors.card, paddingVertical: 6, paddingLeft: 6, paddingRight: 12 }}>
      <Pressable
        onPress={() => toggleChecked(product.id)}
        disabled={readOnly}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isChecked, disabled: readOnly }}
        accessibilityLabel={`${title} abhaken`}
        style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <CheckCircle checked={isChecked} />
      </Pressable>
      <Pressable
        onPress={() => router.push({ pathname: '/listen-artikel/[id]', params: { id: product.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${item.quantity} × ${title}, ${product.packageSize}. ${detail ?? ''}${dated ? `, ${observationText(dated)}` : ''}${item.lineTotal !== undefined ? `. ${formatEuro(item.lineTotal)}` : ''}`}
        accessibilityHint="Menge ändern, Preise ansehen oder entfernen"
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 }}>
        <ProductImage product={product} thumbnail iconSize={22}
          style={{ width: TOUCH, height: TOUCH, backgroundColor: Colors.card, opacity: isChecked ? 0.55 : 1 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="extrabold" size={15} numberOfLines={2} color={isChecked ? Colors.textSecondary : Colors.text}
            style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
            {item.quantity} × {title} · {product.packageSize}
          </AppText>
          {detail || person ? (
            <AppText size={12} numberOfLines={2} weight={observation ? 'regular' : 'bold'} color={observation ? Colors.textSecondary : Colors.warningText}>
              {detail}{person}
            </AppText>
          ) : null}
        </View>
        {/* Rechts der Preis, darunter klein das Datum der Beobachtung. */}
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {item.lineTotal !== undefined ? (
            <DisplayText size={18} color={isChecked ? Colors.textSecondary : Colors.text}>{formatEuro(item.lineTotal)}</DisplayText>
          ) : (
            <AppText weight="bold" size={18} color={Colors.textSecondary}>–</AppText>
          )}
          {dated ? <ObservedDate observation={dated} /> : null}
        </View>
      </Pressable>
    </View>
  );
}

function CartScreen({ onView, cleared, onCleared, onUndo }: {
  onView: (view: BasketView) => void;
  cleared?: ClearedList;
  onCleared: (snapshot: ClearedList) => void;
  onUndo: () => void;
}) {
  const { cart, checked, clearChecked, clearList, activeList } = useAppState();
  const { itemMeta, memberName, session, isReadOnly } = useFamily();
  const readOnly = isReadOnly(activeList);
  const { plan, products, loading } = useListPlan();
  const top = useAndroidInsets().top;
  const meta = activeList.shared ? itemMeta[activeList.shared.listId] : undefined;
  // Bei gemeinsamen Listen: wer etwas hinzugefuegt bzw. abgehakt hat (nicht man selbst).
  const personLabel = (entry: { addedBy: string | null; checkedBy: string | null } | undefined, isChecked: boolean) => {
    const userId = isChecked ? entry?.checkedBy : entry?.addedBy;
    if (!userId || userId === session?.user.id) return '';
    const name = memberName(userId);
    return name ? ` · ${isChecked ? 'abgehakt' : 'von'} ${name}` : '';
  };

  if (cart.length === 0 || !plan) {
    return <EmptyCart onView={onView} cleared={cleared?.listId === activeList.id ? cleared : undefined} onUndo={onUndo} />;
  }

  // Ohne Nachfrage, danach kurz „Rückgängig“ (Festlegung 13.12.2026). Gemeinsame Listen werden für alle geleert.
  const clearNow = () => {
    onCleared({ listId: activeList.id, name: activeList.name, lines: activeList.lines, checked: activeList.checked });
    clearList(activeList.id);
  };

  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? productTitle(product) : 'einen Artikel';
  };
  // „4 Artikel“ zählt Zeilen, nicht Packungen.
  const subtitle = cart.length === 1 ? '1 Artikel' : `${cart.length} Artikel`;
  const demo = !loading && plan.items.some((item) => (item.observation ?? item.elsewhere)?.demo);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      // Unten Platz für die schwebende Tab-Leiste.
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three + top, gap: 12, paddingBottom: 120 }}>
      <ListHeader subtitle={subtitle} view="liste" onView={onView} />
      <AnswerCard plan={plan} loading={loading} nameOf={nameOf} />

      {/* Direkt über dem ersten Artikel: links die Anzahl, rechts „Korb leeren“ (Festlegung 13.12.2026). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, marginTop: KICKER_GAP.marginTop }}>
        <AppText weight="extrabold" size={15} accessibilityRole="header" style={{ flexShrink: 1 }}>
          {subtitle}
        </AppText>
        {readOnly ? null : (
          <Pressable
            onPress={clearNow}
            accessibilityRole="button"
            accessibilityHint="Entfernt alle Artikel aus diesem Korb. Danach ist kurz Rückgängig möglich."
            style={({ pressed }) => ({ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: Spacing.two, opacity: pressed ? 0.6 : 1 })}>
            <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={15} color={Colors.primary} />
            <AppText weight="bold" size={14} color={Colors.primary}>Korb leeren</AppText>
          </Pressable>
        )}
      </View>

      <View style={{ gap: Spacing.two }}>
        {plan.items.map((item) => (
          <ItemRow key={item.productId} item={item} plan={plan} readOnly={readOnly} person={personLabel(meta?.[item.productId], checked.includes(item.productId))} />
        ))}
        {readOnly ? null : <Pressable
          onPress={() => router.navigate('/suche')}
          accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: Spacing.three, borderRadius: Radius.row, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.border, backgroundColor: pressed ? Colors.butterSoft : 'transparent' })}>
          <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color={Colors.primary} />
          <AppText weight="extrabold" size={14} color={Colors.primary}>Artikel hinzufügen</AppText>
        </Pressable>}
      </View>

      {checked.length > 0 ? (
        <Pressable onPress={clearChecked} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText weight="bold" size={13} color={Colors.primary}>
            Erledigte entfernen ({checked.length})
          </AppText>
        </Pressable>
      ) : null}

      <AppText size={11} color={Colors.textSecondary} style={{ marginTop: Spacing.one }}>
        {demo ? 'Einige Preise sind Beispielpreise zum Testen. ' : ''}
        Summen sind Schätzungen aus Preisbeobachtungen mit dem angegebenen Datum. Im Markt kann der Preis abweichen.
      </AppText>

    </ScrollView>
  );
}
