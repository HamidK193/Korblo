import { Link, router } from 'expo-router';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { KorbloWordmark } from '@/components/korblo-wordmark';
import { ProductCard } from '@/components/product-card';
import { ListState } from '@/components/system-states';
import { AppText, DisplayText, Icon, MetaTag, SectionHeader } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, type Product, type PriceObservation } from '@/data/products';
import { dateRangeLabel, formatEuro } from '@/lib/pricing';
import { useBasketComparison } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

// Karten-Stecknadel wie im Konzept (eigene Linie, damit sie überall gleich aussieht).
function MapPin({ size, color = Colors.text }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      <Path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <Circle cx={12} cy={10} r={2.5} />
    </Svg>
  );
}

export function HomeHeader() {
  const { location, unreadCount } = useAppState();
  const place = location.plz ? `${location.plz} · ${location.radiusKm} km` : 'Standort wählen';
  return (
    <View style={{ paddingHorizontal: PAGE, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
        <KorbloWordmark height={27} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={location.plz ? `Standort ${location.plz} ${location.city}, ${location.radiusKm} Kilometer Umkreis` : 'Standort wählen'}
            accessibilityHint="Standort und Radius ändern"
            onPress={() => router.push('/einstellungen/standort')}
            style={({ pressed }) => ({
              flexShrink: 1,
              minHeight: TOUCH,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              borderRadius: Radius.pill,
              backgroundColor: pressed ? Colors.butterSoft : Colors.butter,
            })}>
            <MapPin size={18} />
            <AppText weight="extrabold" size={14} numberOfLines={1} style={{ flexShrink: 1 }}>
              {place}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unreadCount ? `Benachrichtigungen, ${unreadCount} ungelesen` : 'Benachrichtigungen'}
            onPress={() => router.push('/benachrichtigungen')}
            style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} size={20} color={Colors.textSecondary} />
            {unreadCount ? (
              <View style={{ position: 'absolute', top: 11, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary }} />
            ) : null}
          </Pressable>
        </View>
      </View>

      <DisplayText size={29} accessibilityRole="header" style={{ lineHeight: 32 }}>
        {'Was kommt heute\nin den Korb?'}
      </DisplayText>

      <View
        style={{
          minHeight: 54,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingLeft: 18,
          paddingRight: 5,
          borderRadius: Radius.pill,
          backgroundColor: Colors.card,
          boxShadow: `0 2px 0 ${Colors.fieldShadow}`,
        }}>
        <Icon name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={22} />
        <TextInput accessibilityLabel="Produkt oder Marke suchen" placeholder="Milch, Nudeln, Kaffee …"
          placeholderTextColor={Colors.textSecondary} returnKeyType="search" autoCorrect={false}
          onFocus={() => router.navigate({ pathname: '/suche', params: { focus: String(Date.now()) } })}
          style={{ flex: 1, minHeight: TOUCH, fontSize: 16, color: Colors.text }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Barcode scannen"
          onPress={() => router.push('/scanner')}
          style={({ pressed }) => ({
            width: TOUCH,
            height: TOUCH,
            borderRadius: TOUCH / 2,
            backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          })}>
          <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

// Gelbe Korb-Karte: günstigster Markt für die aktive Liste, aus dem vorhandenen Korbvergleich.
export function HomeBasket() {
  const { cart, cartCount, getStore } = useAppState();
  const { best, singleBest, split, splitSaving, products } = useBasketComparison();
  const cardStyle = ({ pressed }: { pressed: boolean }) => ({
    marginHorizontal: PAGE,
    gap: 10,
    paddingVertical: Spacing.four,
    paddingHorizontal: 18,
    borderRadius: Radius.xl,
    backgroundColor: Colors.butter,
    opacity: pressed ? 0.85 : 1,
  });

  if (!cart.length) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dein Korb ist noch leer. Produkte suchen"
        onPress={() => router.navigate('/suche')}
        style={cardStyle}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two }}>
          <AppText weight="extrabold" size={14}>Dein Korb</AppText>
          <AppText weight="extrabold" size={14} color={Colors.priceText}>Suchen ›</AppText>
        </View>
        <DisplayText size={22}>Noch ist dein Korb leer</DisplayText>
        <AppText size={14} style={{ lineHeight: 19 }}>
          Leg Milch, Brot & Co. auf die Liste – Korblo zeigt dir, wo dein Einkauf am günstigsten ist.
        </AppText>
      </Pressable>
    );
  }

  const header = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two }}>
      <AppText weight="extrabold" size={14} style={{ flexShrink: 1 }}>
        Dein Korb · {cartCount} Artikel
      </AppText>
      <AppText weight="extrabold" size={14} color={Colors.priceText}>Vergleich ›</AppText>
    </View>
  );

  if (!best) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Dein Korb, ${cartCount} Artikel. In deinen Märkten liegen noch keine Preise vor. Zum Vergleich`}
        onPress={() => router.navigate('/warenkorb')} style={cardStyle}>
        {header}
        <AppText size={14}>Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor.</AppText>
      </Pressable>
    );
  }

  const store = getStore(best.storeId);
  const observations = cart.flatMap((line) => {
    const observation = products.find((product) => product.id === line.productId)?.prices.find((price) => price.storeId === best.storeId);
    return observation ? [observation] : [];
  });
  const range = dateRangeLabel(observations.map((observation) => observation.observedAt));
  const incomplete = best.missingProductIds.length > 0;
  const partnerId = split && singleBest?.storeId === best.storeId && splitSaving > 0.004
    ? split.storeIds.find((id) => id !== best.storeId)
    : undefined;
  const combined = partnerId
    ? split?.storeIds.includes(best.storeId)
      ? `Mit ${getStore(partnerId).name} kombiniert ${formatEuro(splitSaving)} sparen`
      : `${split?.storeIds.map((id) => getStore(id).name).join(' + ')}: ${formatEuro(splitSaving)} sparen`
    : undefined;
  const meta = [range ? `Stand ${range}` : undefined, incomplete ? `${best.availableCount} von ${cart.length} Preisen` : undefined]
    .filter(Boolean).join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        `Dein Korb, ${cartCount} Artikel`,
        `Am günstigsten bei ${store.name}, ${formatEuro(best.total)} geschätzt`,
        meta,
        combined,
      ].filter(Boolean).join('. ')}
      accessibilityHint="Öffnet den Korbvergleich"
      onPress={() => router.navigate('/warenkorb')}
      style={cardStyle}>
      {header}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: Spacing.three, flexWrap: 'wrap' }}>
        <View style={{ flexShrink: 1 }}>
          <AppText size={14} style={{ lineHeight: 19 }}>Am günstigsten bei</AppText>
          <AppText weight="extrabold" size={17} numberOfLines={2}>{store.name}</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
            {meta ? <AppText size={12} color={Colors.textSecondary}>{meta}</AppText> : null}
            {observations.some((observation) => observation.demo) ? <MetaTag label="Demo" /> : null}
          </View>
        </View>
        <DisplayText size={36} style={{ lineHeight: 40 }}>{formatEuro(best.total)}</DisplayText>
      </View>
      {combined ? (
        <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: Colors.background }}>
          <AppText weight="bold" size={13} color={Colors.green}>{combined}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

// Pastellkreise mit Linien-Symbolen, die 14 Gänge aus data/categories.json („Sonstiges“ nur in der Suche).
export function HomeCategories() {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: PAGE }}>
      {categories.filter((category) => category.id !== 'sonstiges').map((category) => {
        const tint = categoryTint(category.id);
        return (
          <Link key={category.id} href={{ pathname: '/kategorie/[id]', params: { id: category.id } }} asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={category.label} style={{ alignItems: 'center', width: 65, gap: 6 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: tint,
                  borderWidth: tint === '#FFFFFF' ? 1 : 0,
                  borderColor: Colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <CategoryIcon id={category.id} size={26} />
              </View>
              <AppText weight="extrabold" size={11} numberOfLines={2} style={{ textAlign: 'center' }}>
                {category.shortLabel}
              </AppText>
            </Pressable>
          </Link>
        );
      })}
    </ScrollView>
  );
}

export function HomeSlider({ title, items, action, onAction, empty }: {
  title: string; items: { product: Product; price: PriceObservation }[]; action: string; onAction: () => void; empty: string;
}) {
  const { priceData, reloadPrices } = useAppState();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: PAGE }}><SectionHeader title={title} action={action} onAction={onAction} /></View>
      {items.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.three, paddingHorizontal: PAGE }}>
          {items.map(({ product, price }) => <ProductCard key={product.id} product={product} storeId={price.storeId} />)}
        </ScrollView>
      ) : (
        <ListState
          status={priceData.kind === 'offline' || priceData.kind === 'cached' ? 'offline' : 'empty'}
          title={empty}
          loadedAt={priceData.loadedAt}
          text={priceData.kind === 'offline' || priceData.kind === 'cached' ? undefined : 'Aktualisiere die Preisbeobachtungen oder prüfe später erneut.'}
          onRetry={reloadPrices}
          actionLabel="Erneut laden"
          compact
        />
      )}
    </View>
  );
}
