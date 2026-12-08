import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, View } from 'react-native';

import FavoritesScreen from '@/components/list-favorites';
import { ProductImage } from '@/components/product-image';
import { AppText, CheckCircle, DemoNotice, DisplayText, Icon, Kicker, MetaTag, observationText, ObservedDate, RoundButton, Segmented, StoreBadge } from '@/components/ui';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { PriceObservation, Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { listRoute } from '@/lib/cloud-lists';
import { observedRangeLabel, observedRangeText } from '@/lib/observed-date';
import { cheapestPrice, formatEuro, type CartLine, type SplitPlan, type StoreTotal } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { knownProducts, useBasketComparison } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

type Mode = 'ein-markt' | 'aufteilen';

// Stand einer geleerten Liste, damit „Rückgängig“ ihn ein paar Sekunden lang zurückholen kann.
type ClearedList = { listId: string; name: string; lines: CartLine[]; checked: string[] };
const UNDO_MS = 8000;

// Zwischenüberschriften sitzen etwas näher am folgenden Inhalt.
const KICKER_GAP = { marginTop: 2, marginBottom: -4 };

// Haeufige Artikel als Vorschlag fuer eine leere Liste.
const STAPLES = ['milk_15', 'butter_250', 'bananas_1kg', 'pasta_500', 'coffee_500'];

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
      onPress={() => {
        if (personal) router.push('/konto');
        else if (household) router.push({ pathname: '/familie/[id]', params: { id: household.id } });
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, backgroundColor: status?.error ? Colors.warningSoft : Colors.greenSoft, borderRadius: Radius.pill, paddingHorizontal: Inset.compact, paddingVertical: Inset.stepperV }}>
      <Icon
        name={personal ? { ios: 'icloud.fill', android: 'cloud_done', web: 'cloud_done' } : { ios: 'person.2.fill', android: 'group', web: 'group' }}
        size={14}
        color={status?.error ? Colors.warning : Colors.green}
      />
      <AppText size={12} weight="semibold" color={status?.error ? Colors.warning : Colors.green} style={{ flex: 1 }}>
        {status?.error
          ? 'Abgleich gerade nicht möglich – Änderungen werden nachgeholt'
          : personal
            ? `In deinem Konto${synced}`
            : `Gemeinsam mit ${household ? `${household.emoji} ${household.name}` : 'deiner Gruppe'}${synced}`}
      </AppText>
    </Pressable>
  );
}

// Kopf wie im Konzept: „Meine Liste“, Anzahl und Datum der Preise; Tippen wechselt die Liste.
function ListHeader({ subtitle, subtitleLabel = subtitle, onFavorites }: { subtitle: string; subtitleLabel?: string; onFavorites: () => void }) {
  const { activeList, lists } = useAppState();
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <Pressable
          onPress={() => router.push('/listen')}
          accessibilityRole="button"
          accessibilityLabel={`Meine Liste: ${activeList.name}. ${subtitleLabel}`}
          accessibilityHint="Listen wechseln oder neu anlegen"
          style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <DisplayText size={28} style={{ lineHeight: 31 }}>Meine Liste</DisplayText>
            <Icon name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={14} color={Colors.textSecondary} />
          </View>
          <AppText size={13} color={Colors.textSecondary}>
            {lists.length > 1 ? `${activeList.emoji} ${activeList.name} · ` : ''}{subtitle}
          </AppText>
        </Pressable>
        <RoundButton icon={{ ios: 'heart', android: 'favorite_border', web: 'favorite_border' }} label="Favoriten" onPress={onFavorites} />
        <RoundButton
          icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
          label="Liste teilen"
          onPress={() => router.push({ pathname: '/liste-teilen/[id]', params: { id: activeList.id } })}
        />
      </View>
      <SyncLine />
    </View>
  );
}

// Leere Ansicht in einer Butter-Karte, statt Platzhaltertext.
function EmptyNote({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ gap: 4, padding: Spacing.four, borderRadius: Radius.panel, backgroundColor: Colors.butterSoft }}>
      <AppText weight="extrabold" size={15}>{title}</AppText>
      <AppText size={13} color={Colors.textSecondary} style={{ lineHeight: 18 }}>{text}</AppText>
    </View>
  );
}

// Butter-Leiste nach „Liste leeren“: kurz „Rückgängig“ anbieten.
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
        style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Radius.pill, backgroundColor: pressed ? Colors.primaryDark : 'transparent' })}>
        <AppText weight="extrabold" size={14} color={Colors.butter}>Rückgängig</AppText>
      </Pressable>
    </View>
  );
}

function EmptyCart({ onFavorites, cleared, onUndo }: { onFavorites: () => void; cleared?: ClearedList; onUndo: () => void }) {
  const { favorites, addToCart, activeStoreIds } = useAppState();
  const all = knownProducts();
  const suggestions = [...new Set([...favorites, ...STAPLES])]
    .map((id) => all.find((product) => product.id === id))
    .filter((product): product is Product => product !== undefined)
    .slice(0, 6);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, gap: 12, paddingBottom: Spacing.six }}>
      <ListHeader subtitle="Noch keine Artikel" onFavorites={onFavorites} />
      {cleared ? <UndoBar cleared={cleared} onUndo={onUndo} /> : null}
      <View style={{ gap: 10, paddingVertical: Spacing.four, paddingHorizontal: 18, borderRadius: Radius.xl, backgroundColor: Colors.butter }}>
        <DisplayText size={22}>Deine Liste ist noch leer</DisplayText>
        <AppText size={14} style={{ lineHeight: 19 }}>
          Füge Artikel hinzu – Korblo vergleicht deinen Einkauf über deine Märkte und zeigt, wo er am günstigsten ist.
        </AppText>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/suche')}
            style={({ pressed }) => ({ minHeight: TOUCH, paddingHorizontal: 18, borderRadius: Radius.pill, justifyContent: 'center', backgroundColor: pressed ? Colors.primaryDark : Colors.primary })}>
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
                      {price ? <ObservedDate observation={price} /> : null}
                    </View>
                  </View>
                  <Pressable
                    onPress={() => addToCart(product.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${title} auf die Liste`}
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
  const [view, setView] = useState<'liste' | 'favoriten'>('liste');
  const [cleared, setCleared] = useState<ClearedList>();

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

  if (view === 'favoriten') {
    return (
      <FavoritesScreen
        header={
          <Pressable
            accessibilityRole="button"
            onPress={() => setView('liste')}
            style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
            <Icon name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} size={16} color={Colors.primary} />
            <AppText weight="extrabold" size={15} color={Colors.primary}>Meine Liste</AppText>
          </Pressable>
        }
      />
    );
  }
  return <CartScreen onFavorites={() => setView('favoriten')} cleared={cleared} onCleared={onCleared} onUndo={onUndo} />;
}

// Rangliste der Märkte, Platz 1 in Butter.
function RankingCard({ ranked, itemCount }: { ranked: StoreTotal[]; itemCount: number }) {
  const { getStore } = useAppState();
  return (
    <View accessibilityRole="list" accessibilityLabel="Märkte nach Summe" style={{ padding: 8, gap: 4, borderRadius: Radius.panel, backgroundColor: Colors.card }}>
      {ranked.map((item, index) => {
        const store = getStore(item.storeId);
        const first = index === 0;
        const distance = Number.isFinite(store.distanceKm) ? `${store.distanceKm.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : undefined;
        const meta = [`${item.availableCount} von ${itemCount} Preisen`, distance].filter(Boolean).join(' · ');
        return (
          <View
            key={item.storeId}
            accessible
            accessibilityLabel={`Platz ${index + 1}: ${store.name}, ${formatEuro(item.total)} geschätzt, ${meta}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: Radius.row, backgroundColor: first ? Colors.butter : 'transparent' }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: first ? Colors.inverse : Colors.butterSoft }}>
              <AppText weight="extrabold" size={14} color={first ? Colors.butter : Colors.text}>{index + 1}</AppText>
            </View>
            <StoreBadge storeId={item.storeId} size="large" />
            <View style={{ flex: 1 }}>
              <AppText weight="extrabold" size={15} numberOfLines={1}>{store.name}</AppText>
              <AppText size={12} color={first ? Colors.text : Colors.textSecondary}>{meta}</AppText>
            </View>
            <DisplayText size={first ? 24 : 20}>{formatEuro(item.total)}</DisplayText>
          </View>
        );
      })}
      <AppText size={12} color={Colors.textSecondary} style={{ paddingTop: 2, paddingHorizontal: 10, paddingBottom: 6 }}>
        Fehlende Preise sind nicht eingerechnet.
      </AppText>
    </View>
  );
}

// Minz-Karte für die Kombination aus zwei Märkten.
function SplitCard({ split, saving, onPress }: { split: SplitPlan; saving: number; onPress?: () => void }) {
  const { getStore } = useAppState();
  const names = split.storeIds.map((id) => getStore(id).name).join(' + ');
  const detail = saving > 0.004 ? `${formatEuro(saving)} gespart, zwei Wege` : 'Ein einzelner Markt ist hier genauso günstig.';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${names}: ${formatEuro(split.total)} geschätzt. ${detail}`}
      accessibilityHint={onPress ? 'Zeigt die Aufteilung auf zwei Märkte' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: Spacing.four,
        borderRadius: Radius.large,
        backgroundColor: Colors.greenSoft,
        opacity: pressed ? 0.85 : 1,
      })}>
      <Icon name={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }} size={22} color={Colors.green} />
      <View style={{ flex: 1 }}>
        <AppText weight="extrabold" size={14} color={Colors.greenDark}>{names}: {formatEuro(split.total)}</AppText>
        <AppText size={14} color={Colors.greenDark}>{detail}</AppText>
      </View>
      {onPress ? <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} color={Colors.green} /> : null}
    </Pressable>
  );
}

function CartScreen({ onFavorites, cleared, onCleared, onUndo }: {
  onFavorites: () => void;
  cleared?: ClearedList;
  onCleared: (snapshot: ClearedList) => void;
  onUndo: () => void;
}) {
  const { cart, checked, setQuantity, toggleChecked, clearChecked, clearList, getStore, activeList, cartCount } = useAppState();
  const { itemMeta, memberName, session, personalHouseholdId } = useFamily();
  const { totals, best, split, splitSaving, products } = useBasketComparison();
  const [mode, setMode] = useState<Mode>('ein-markt');
  const [editing, setEditing] = useState<string>();
  const meta = activeList.shared ? itemMeta[activeList.shared.listId] : undefined;
  // Bei gemeinsamen Listen: wer etwas hinzugefuegt bzw. abgehakt hat (nicht man selbst).
  const personLabel = (entry: { addedBy: string | null; checkedBy: string | null } | undefined, isChecked: boolean) => {
    const userId = isChecked ? entry?.checkedBy : entry?.addedBy;
    if (!userId || userId === session?.user.id) return '';
    const name = memberName(userId);
    return name ? ` · ${isChecked ? 'abgehakt' : 'von'} ${name}` : '';
  };

  if (cart.length === 0) {
    return <EmptyCart onFavorites={onFavorites} cleared={cleared?.listId === activeList.id ? cleared : undefined} onUndo={onUndo} />;
  }

  // Erst nachfragen; danach kurz „Rückgängig“. Gemeinsame Listen werden für alle geleert.
  const confirmClear = () => {
    const count = cart.length;
    const text = count === 1
      ? `Der Artikel wird aus „${activeList.name}“ entfernt.`
      : `Alle ${count} Artikel werden aus „${activeList.name}“ entfernt.`;
    const forGroup = listRoute(activeList, personalHouseholdId) === 'group';
    Alert.alert('Liste leeren?', forGroup ? `${text} Auch für alle in der Gruppe.` : text, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Leeren',
        style: 'destructive',
        onPress: () => {
          onCleared({ listId: activeList.id, name: activeList.name, lines: activeList.lines, checked: activeList.checked });
          clearList(activeList.id);
        },
      },
    ]);
  };

  const ranked = totals.filter((item) => item.availableCount > 0);
  const find = (productId: string) => products.find((product) => product.id === productId);
  const priceAt = (productId: string, storeId?: StoreId): PriceObservation | undefined =>
    storeId ? find(productId)?.prices.find((price) => price.storeId === storeId) : undefined;
  const used = cart.flatMap((line) => ranked.flatMap((item) => priceAt(line.productId, item.storeId) ?? []));
  const usedDates = used.map((observation) => observation.observedAt);
  const range = observedRangeText(usedDates);
  const subtitle = [`${cartCount} Artikel`, range].filter(Boolean).join(' · ');
  const subtitleLabel = [`${cartCount} Artikel`, observedRangeLabel(usedDates)].filter(Boolean).join(', ');
  const splitMode = mode === 'aufteilen';
  const storeFor = (productId: string) => (splitMode ? split?.assignments[productId] : best?.storeId);
  const section = splitMode
    ? split ? `Aufgeteilt auf ${split.storeIds.map((id) => getStore(id).name).join(' + ')}` : undefined
    : best ? `Preise bei ${getStore(best.storeId).name}` : 'Deine Artikel';

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, gap: 12, paddingBottom: Spacing.six }}>
      <ListHeader subtitle={subtitle} subtitleLabel={subtitleLabel} onFavorites={onFavorites} />
      <Segmented
        label="Vergleich"
        value={mode}
        onChange={setMode}
        options={[{ value: 'ein-markt', label: 'Ein Markt' }, { value: 'aufteilen', label: 'Zwei Märkte' }]}
      />

      {splitMode ? (
        split ? <SplitCard split={split} saving={splitSaving} /> : (
          <EmptyNote title="Keine Aufteilung möglich" text="Mit zwei deiner Märkte lassen sich noch nicht alle Artikel abdecken. Für einige fehlen Preisbeobachtungen." />
        )
      ) : (
        <>
          {ranked.length ? <RankingCard ranked={ranked} itemCount={cart.length} /> : (
            <EmptyNote title="Noch keine Preise" text="Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor. Sobald es welche gibt, siehst du hier die Rangliste." />
          )}
          {split && splitSaving > 0.004 ? <SplitCard split={split} saving={splitSaving} onPress={() => setMode('aufteilen')} /> : null}
        </>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
        {section ? <View style={{ flexShrink: 1 }}><Kicker style={KICKER_GAP}>{section}</Kicker></View> : <View />}
        {checked.length > 0 ? (
          <Pressable onPress={clearChecked} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <AppText weight="bold" size={13} color={Colors.primary}>
              Erledigte entfernen ({checked.length})
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {/* Artikel mit runden Abhaken-Kreisen; Tippen auf den Artikel zeigt die Menge. */}
      <View style={{ gap: Spacing.two }}>
        {cart.map((line) => {
          const product = find(line.productId);
          if (!product) return null;
          const title = productTitle(product);
          const isChecked = checked.includes(product.id);
          const storeId = storeFor(product.id);
          const observation = priceAt(product.id, storeId);
          const elsewhere = !observation && product.prices.length ? cheapestPrice(product) : undefined;
          const quantityText = `${line.quantity} ×`;
          // Bei Basics-Preisen steht der konkrete Artikel der Kette dabei: „bei Lidl: Milbona H-Milch 1,5 %“.
          const chainName = observation ? getChain(observation.storeId).name : undefined;
          const where = observation?.offerName ? `bei ${chainName}: ${observation.offerName}` : splitMode ? chainName : undefined;
          // Links die Angaben, rechts nur das Datum der Beobachtung.
          const detail = observation
            ? [where, `${quantityText} ${formatEuro(observation.price)}`].filter(Boolean).join(' · ')
            : elsewhere
              ? `${storeId ? 'Hier kein Preis' : 'Kein Vergleich'} · ${getChain(elsewhere.storeId).name} ${formatEuro(elsewhere.price)}`
              : 'Noch keine Preisbeobachtung';
          const dated = observation ?? elsewhere;
          const open = editing === product.id;
          return (
            <View key={line.productId} style={{ borderRadius: Radius.row, backgroundColor: Colors.card, paddingVertical: 8, paddingLeft: 8, paddingRight: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Pressable
                  onPress={() => toggleChecked(product.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isChecked }}
                  accessibilityLabel={`${title} abhaken`}
                  style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                  <CheckCircle checked={isChecked} />
                </Pressable>
                <Pressable
                  onPress={() => setEditing(open ? undefined : product.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${title}, ${product.packageSize}. ${detail}${dated ? `, ${observationText(dated)}` : ''}${observation ? `. Zusammen ${formatEuro(observation.price * line.quantity)}` : ''}`}
                  accessibilityHint="Menge ändern"
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH }}>
                  <ProductImage product={product} thumbnail iconSize={22}
                    style={{ width: TOUCH, height: TOUCH, backgroundColor: Colors.card, opacity: isChecked ? 0.55 : 1, marginLeft: 8 }} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <AppText weight="extrabold" size={14} numberOfLines={2} color={isChecked ? Colors.textSecondary : Colors.text}
                      style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
                      {title} · {product.packageSize}
                    </AppText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                        <AppText size={12} weight={observation ? 'regular' : 'bold'} color={observation ? Colors.textSecondary : Colors.warningText} style={{ flexShrink: 1 }}>
                          {detail}{personLabel(meta?.[product.id], isChecked)}
                        </AppText>
                        {observation?.demo ? <MetaTag label="Demo" /> : null}
                      </View>
                      {dated ? <ObservedDate observation={dated} /> : null}
                    </View>
                  </View>
                  {observation ? (
                    <DisplayText size={18} color={isChecked ? Colors.textSecondary : Colors.text}>
                      {formatEuro(observation.price * line.quantity)}
                    </DisplayText>
                  ) : (
                    <AppText weight="bold" size={18} color={Colors.textSecondary}>–</AppText>
                  )}
                </Pressable>
              </View>
              {open ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.two, paddingTop: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: Radius.pill, backgroundColor: Colors.butterSoft }}>
                    <Pressable onPress={() => setQuantity(product.id, line.quantity - 1)} accessibilityRole="button"
                      accessibilityLabel={line.quantity > 1 ? 'Menge verringern' : `${title} entfernen`}
                      style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={line.quantity > 1 ? { ios: 'minus', android: 'remove', web: 'remove' } : { ios: 'trash', android: 'delete', web: 'delete' }} size={16} />
                    </Pressable>
                    <AppText weight="extrabold" size={15} accessibilityLabel={`Menge ${line.quantity}`} style={{ minWidth: 24, textAlign: 'center' }}>
                      {line.quantity}
                    </AppText>
                    <Pressable onPress={() => setQuantity(product.id, line.quantity + 1)} accessibilityRole="button" accessibilityLabel="Menge erhöhen"
                      style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} />
                    </Pressable>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: product.id } })}
                    style={{ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.two }}>
                    <AppText weight="bold" size={13} color={Colors.primary}>Preise ansehen</AppText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Dezent am Ende der Artikel: ganze Liste leeren (mit Nachfrage). */}
      <Pressable
        onPress={confirmClear}
        accessibilityRole="button"
        accessibilityHint="Fragt nach und entfernt dann alle Artikel aus dieser Liste."
        style={({ pressed }) => ({ alignSelf: 'flex-end', minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two, opacity: pressed ? 0.6 : 1 })}>
        <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={15} color={Colors.textSecondary} />
        <AppText weight="bold" size={13} color={Colors.textSecondary}>Liste leeren</AppText>
      </Pressable>

      <View style={{ gap: 10, marginTop: Spacing.two }}>
        {best ? (
          <Pressable
            onPress={() => router.push({ pathname: '/einkaufsmodus', params: { markt: best.storeId } })}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: 54,
              borderRadius: Radius.pill,
              paddingHorizontal: Spacing.four,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
            })}>
            <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ textAlign: 'center' }}>
              Einkaufsmodus starten · {getStore(best.storeId).name}
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => router.push('/marktvergleich')}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 54,
            borderRadius: Radius.pill,
            borderWidth: 2,
            borderColor: Colors.text,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? Colors.butterSoft : Colors.card,
          })}>
          <AppText weight="extrabold" size={16}>
            Details & Route ansehen
          </AppText>
        </Pressable>
        <AppText size={11} color={Colors.textSecondary}>
          Summen sind Schätzungen aus den Preisbeobachtungen mit dem angegebenen Datum. Artikel ohne Preisbeobachtung sind nicht eingerechnet.
        </AppText>
      </View>

      {cart.some((line) => find(line.productId)?.prices.some((price) => price.demo)) ? <DemoNotice /> : null}
    </ScrollView>
  );
}
