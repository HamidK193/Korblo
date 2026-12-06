import { ProductImage } from '@/components/product-image';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ListState } from '@/components/system-states';
import FavoritesScreen from '@/components/list-favorites';
import { AppText, Card, DemoNotice, Icon, SourceLine, StoreBadge } from '@/components/ui';
import { Colors, Radius, Spacing, Inset } from '@/constants/theme';
import { catalogProducts, products } from '@/data/products';
import { bestTwoStoreSplit, cheapestPrice, formatEuro, totalsPerStore } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

type Mode = 'ein-markt' | 'aufteilen';

// Haeufige Artikel als Vorschlag fuer eine leere Liste.
const STAPLES = ['milk_15', 'butter_250', 'bananas_1kg', 'pasta_500', 'coffee_500'];

// Kopf mit Listen-Auswahl und Teilen.
// Hinweis bei gemeinsamen Listen: Gruppe und letzter Abgleich.
function SyncLine() {
  const { activeList } = useAppState();
  const { households, syncStatus } = useFamily();
  if (!activeList.shared) return null;
  const household = households.find((item) => item.id === activeList.shared?.householdId);
  const status = syncStatus[activeList.shared.listId];
  const time = status?.syncedAt ? new Date(status.syncedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : undefined;
  return (
    <Pressable
      onPress={() => household && router.push({ pathname: '/familie/[id]', params: { id: household.id } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, backgroundColor: status?.error ? '#FFF6E5' : Colors.greenSoft, borderRadius: Radius.medium, paddingHorizontal: Inset.compact, paddingVertical: Inset.stepperV }}>
      <Icon name={{ ios: 'person.2.fill', android: 'group', web: 'group' }} size={14} color={status?.error ? Colors.warning : Colors.green} />
      <AppText size={12} weight="semibold" color={status?.error ? Colors.warning : Colors.green} style={{ flex: 1 }}>
        {status?.error
          ? 'Abgleich gerade nicht möglich – Änderungen werden nachgeholt'
          : `Gemeinsam mit ${household ? `${household.emoji} ${household.name}` : 'deiner Gruppe'}${time ? ` · synchronisiert ${time}` : ''}`}
      </AppText>
    </Pressable>
  );
}

function ListHeader() {
  const { activeList, lists } = useAppState();
  return (
    <View style={{ gap: Spacing.two }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
      <Pressable
        onPress={() => router.push('/listen')}
        accessibilityRole="button"
        accessibilityLabel={`Liste ${activeList.name}, Listen wechseln`}
        style={{ flex: 1, gap: 2 }}>
        <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ letterSpacing: 0.4 }}>
          {lists.length > 1 ? `WARENKORB · ${lists.length} LISTEN` : 'WARENKORB'}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText weight="extrabold" size={26} numberOfLines={1} style={{ flexShrink: 1 }}>
            {activeList.emoji} {activeList.name}
          </AppText>
          <Icon name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={16} color={Colors.textSecondary} />
        </View>
      </Pressable>
      <Pressable
        onPress={() => router.push({ pathname: '/liste-teilen/[id]', params: { id: activeList.id } })}
        accessibilityLabel="Liste teilen"
        hitSlop={8}
        style={{ width: 40, height: 40, borderRadius: Radius.medium, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={18} color={Colors.primary} />
      </Pressable>
    </View>
    <SyncLine />
    </View>
  );
}

function EmptyCart() {
  const { favorites, addToCart, activeStoreIds } = useAppState();
  const suggestions = [...new Set([...favorites, ...STAPLES])]
    .map((id) => products.find((product) => product.id === id))
    .filter((product) => product !== undefined)
    .slice(0, 6);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.six }}>
      <ListHeader />
      <ListState
        status="empty"
        title="Diese Liste ist noch leer"
        text="Füge Artikel hinzu – wir zeigen dir, wo dein Einkauf am günstigsten ist."
        onRetry={() => router.push('/suche')}
        actionLabel="Erste Artikel hinzufügen">
        <Pressable
          onPress={() => router.push('/scanner')}
          accessibilityRole="button"
          accessibilityLabel="Barcode scannen"
          style={{ width: 50, borderRadius: Radius.pill, backgroundColor: Colors.text, alignItems: 'center', justifyContent: 'center', padding: Inset.compact }}>
          <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={20} color="#FFFFFF" />
        </Pressable>
      </ListState>

      {suggestions.length > 0 ? (
        <View style={{ gap: Spacing.two }}>
          <AppText weight="extrabold" size={17}>
            Vorschläge
          </AppText>
          {suggestions.map((product) => (
            <View
              key={product.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Inset.compact, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border }}>
              <ProductImage product={product} style={{ width: 44, height: 44 }} thumbnail />
              <View style={{ flex: 1 }}>
                <AppText weight="bold" size={14} numberOfLines={1}>
                  {product.brand} {product.name}
                </AppText>
                <AppText size={12} color={Colors.textSecondary}>
                  {product.packageSize} · ab {formatEuro(cheapestPrice(product, activeStoreIds).price)}
                  {favorites.includes(product.id) ? ' · Favorit' : ''}
                </AppText>
                <SourceLine observation={cheapestPrice(product, activeStoreIds)} />
              </View>
              <Pressable
                onPress={() => addToCart(product.id)}
                accessibilityLabel={`${product.name} hinzufügen`}
                hitSlop={6}
                style={{ width: 34, height: 34, borderRadius: Radius.pill, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

export default function ListScreen() {
  const [segment, setSegment] = useState<'Einkauf' | 'Favoriten'>('Einkauf');
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: Spacing.four, gap: Spacing.two }}>
        {(['Einkauf', 'Favoriten'] as const).map((item) => (
          <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: segment === item }} onPress={() => setSegment(item)}
            style={{ flex: 1, alignItems: 'center', padding: Spacing.three, borderRadius: Radius.pill, backgroundColor: segment === item ? Colors.card : Colors.tile }}>
            <AppText weight="bold">{item}</AppText>
          </Pressable>
        ))}
      </View>
      {segment === 'Einkauf' ? <CartScreen /> : <FavoritesScreen />}
    </View>
  );
}

function CartScreen() {
  const { cart, checked, setQuantity, toggleChecked, clearChecked, activeStoreIds, getStore, activeList } = useAppState();
  const { itemMeta, memberName, session } = useFamily();
  const meta = activeList.shared ? itemMeta[activeList.shared.listId] : undefined;
  // Bei gemeinsamen Listen: wer etwas hinzugefuegt bzw. abgehakt hat (nicht man selbst).
  const personLabel = (entry: { addedBy: string | null; checkedBy: string | null } | undefined, isChecked: boolean) => {
    const userId = isChecked ? entry?.checkedBy : entry?.addedBy;
    if (!userId || userId === session?.user.id) return '';
    const name = memberName(userId);
    return name ? ` · ${isChecked ? 'abgehakt' : 'von'} ${name}` : '';
  };
  const [mode, setMode] = useState<Mode>('ein-markt');

  if (cart.length === 0) {
    return <EmptyCart />;
  }

  const storeIds = activeStoreIds;
  const allProducts = [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
  const totals = totalsPerStore(cart, allProducts, storeIds);
  const best = totals.find((item) => item.availableCount > 0);
  const split = bestTwoStoreSplit(cart, allProducts, storeIds);
  const completeStores = totals.filter((item) => item.missingProductIds.length === 0);
  const singleBest = completeStores[0];
  const splitSaving = split && singleBest ? singleBest.total - split.total : 0;
  const splitObservations = split ? [...new Map(cart.flatMap((line) => {
    const observation = allProducts.find((product) => product.id === line.productId)?.prices.find((price) => price.storeId === split.assignments[line.productId]);
    return observation ? [[`${observation.source}|${observation.observedAt}|${observation.demo}`, observation] as const] : [];
  })).values()] : [];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.six }}>
      <ListHeader />
      {checked.length > 0 ? (
        <Pressable onPress={clearChecked} hitSlop={8} style={{ alignSelf: 'flex-end' }}>
          <AppText weight="bold" size={14} color={Colors.primary}>
            Erledigte entfernen ({checked.length})
          </AppText>
        </Pressable>
      ) : null}

      {/* Artikel */}
      <View style={{ gap: Spacing.two }}>
        {cart.map((line) => {
          const product = allProducts.find((item) => item.id === line.productId);
          if (!product) return null;
          const isChecked = checked.includes(product.id);
          const assignedStore = mode === 'aufteilen' && split ? split.assignments[product.id] : undefined;
          const price = product.prices.length ? cheapestPrice(product, activeStoreIds) : undefined;
          return (
            <View
              key={line.productId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.three,
                backgroundColor: Colors.card,
                borderRadius: Radius.large,
                padding: Inset.compact,
                borderWidth: 1,
                borderColor: Colors.border,
                opacity: isChecked ? 0.55 : 1,
              }}>
              <Pressable
                onPress={() => toggleChecked(product.id)}
                accessibilityLabel={isChecked ? 'Als nicht erledigt markieren' : 'Abhaken'}
                hitSlop={8}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  borderWidth: 2,
                  borderColor: isChecked ? Colors.green : Colors.border,
                  backgroundColor: isChecked ? Colors.green : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {isChecked ? (
                  <AppText weight="bold" size={14} color="#FFFFFF">
                    ✓
                  </AppText>
                ) : null}
              </Pressable>
              <ProductImage product={product} style={{ width: 48, height: 48 }} thumbnail />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="bold" size={14} numberOfLines={1} style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
                  {product.brand} {product.name}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {assignedStore ? <StoreBadge storeId={assignedStore} /> : null}
                  <AppText size={12} color={Colors.textSecondary}>
                    {product.packageSize} · {price ? `ab ${formatEuro(price.price)}` : 'Keine Preisbeobachtung'}
                    {personLabel(meta?.[product.id], isChecked)}
                  </AppText>
                </View>
                {price ? <SourceLine observation={price} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border }}>
                <Pressable onPress={() => setQuantity(product.id, line.quantity - 1)} hitSlop={6} style={{ paddingHorizontal: Inset.stepperH, paddingVertical: Inset.stepperV }}>
                  <AppText weight="bold">−</AppText>
                </Pressable>
                <AppText weight="bold" size={14}>
                  {line.quantity}
                </AppText>
                <Pressable onPress={() => setQuantity(product.id, line.quantity + 1)} hitSlop={6} style={{ paddingHorizontal: Inset.stepperH, paddingVertical: Inset.stepperV }}>
                  <AppText weight="bold">+</AppText>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      {/* Marktvergleich */}
      <View style={{ gap: Spacing.three }}>
        <AppText weight="extrabold" size={19}>
          Wo kaufst du am günstigsten?
        </AppText>
        <View style={{ flexDirection: 'row', backgroundColor: Colors.tile, borderRadius: Radius.pill, padding: Inset.segment }}>
          {(['ein-markt', 'aufteilen'] as Mode[]).map((item) => (
            <Pressable
              key={item}
              onPress={() => setMode(item)}
              style={{ flex: 1, borderRadius: Radius.pill, paddingVertical: Inset.segmentItem, alignItems: 'center', backgroundColor: mode === item ? Colors.card : 'transparent' }}>
              <AppText weight="bold" size={13} color={mode === item ? Colors.text : Colors.textSecondary}>
                {item === 'ein-markt' ? 'Ein Markt' : '2 Märkte aufteilen'}
              </AppText>
            </Pressable>
          ))}
        </View>

        {mode === 'aufteilen' && split ? (
          <Card style={{ backgroundColor: Colors.green, borderColor: Colors.green, gap: Spacing.two }}>
            <AppText weight="extrabold" size={20} color="#FFFFFF">
              {getStore(split.storeIds[0]).name} + {getStore(split.storeIds[1]).name}: {formatEuro(split.total)} geschätzt
            </AppText>
            {splitObservations.map((observation) => <SourceLine key={`${observation.source}|${observation.observedAt}|${observation.demo}`} observation={observation} />)}
            <AppText size={13} color="#DCEFE4">
              {splitSaving > 0
                ? `Spart ca. ${formatEuro(splitSaving)} gegenüber dem günstigsten Einzelmarkt.`
                : 'Ein einzelner Markt ist hier genauso günstig.'}{' '}
              Die Zuordnung siehst du oben an jedem Artikel.
            </AppText>
          </Card>
        ) : null}

        {mode === 'ein-markt'
          ? totals.map((item, index) => {
              const store = getStore(item.storeId);
              const isBest = item === best;
              const extra = best ? item.total - best.total : 0;
              const observations = [...new Map(cart.flatMap((line) => {
                const observation = allProducts.find((product) => product.id === line.productId)?.prices.find((price) => price.storeId === item.storeId);
                return observation ? [[`${observation.source}|${observation.observedAt}|${observation.demo}`, observation] as const] : [];
              })).values()];
              return (
                <View
                  key={item.storeId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.three,
                    padding: Inset.row,
                    borderRadius: Radius.large,
                    backgroundColor: isBest ? Colors.greenSoft : Colors.card,
                    borderWidth: 1,
                    borderColor: isBest ? Colors.greenSoft : Colors.border,
                  }}>
                  <AppText weight="extrabold" size={15} color={isBest ? Colors.green : Colors.textSecondary} style={{ width: 18 }}>
                    {index + 1}.
                  </AppText>
                  <StoreBadge storeId={item.storeId} size="large" />
                  <View style={{ flex: 1 }}>
                    <AppText weight="bold" size={15}>
                      {store.name}
                      {isBest ? '  · Günstigste Schätzung' : ''}
                    </AppText>
                    <AppText size={12} color={item.missingProductIds.length ? Colors.warning : Colors.textSecondary}>
                      {item.availableCount} von {cart.length} Artikeln
                      {item.missingProductIds.length ? ' · Preise fehlen' : ''}
                    </AppText>
                    {observations.map((observation) => <SourceLine key={`${observation.source}|${observation.observedAt}|${observation.demo}`} observation={observation} />)}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <AppText weight="extrabold" size={17} color={isBest ? Colors.green : Colors.text}>
                      {item.availableCount ? `${formatEuro(item.total)} geschätzt` : 'Keine Preisbeobachtung'}
                    </AppText>
                    {!isBest && item.missingProductIds.length === 0 && extra > 0.004 ? (
                      <AppText size={11} weight="semibold" color={Colors.deal}>
                        +{formatEuro(extra)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              );
            })
          : null}

        <Link href="/marktvergleich" asChild>
          <Pressable
            style={({ pressed }) => ({
              borderRadius: Radius.pill,
              borderWidth: 1.5,
              borderColor: Colors.primary,
              paddingVertical: Inset.compact,
              alignItems: 'center',
              backgroundColor: pressed ? Colors.primarySoft : Colors.card,
            })}>
            <AppText weight="bold" size={14} color={Colors.primary}>
              Details & Route ansehen
            </AppText>
          </Pressable>
        </Link>

        {best ? <Link href={{ pathname: '/einkaufsmodus', params: { markt: best.storeId } }} asChild>
          <Pressable
            style={({ pressed }) => ({
              borderRadius: Radius.pill,
              paddingVertical: Inset.buttonV,
              alignItems: 'center',
              backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
            })}>
            <AppText weight="bold" size={15} color="#FFFFFF">
              Einkaufsmodus starten · {getStore(best.storeId).name}
            </AppText>
          </Pressable>
        </Link> : null}

        <AppText size={11} color={Colors.textSecondary}>
          Summen sind Schätzungen aus den angegebenen Preisbeobachtungen. Artikel ohne Preisbeobachtung sind nicht eingerechnet.
        </AppText>
      </View>

      {cart.some((line) => allProducts.find((product) => product.id === line.productId)?.prices.some((price) => price.demo)) ? <DemoNotice /> : null}
    </ScrollView>
  );
}
