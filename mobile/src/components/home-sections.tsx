import { Link, router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { CategoryIcon, categoryTint, isPlainCategory } from '@/components/category-icon';
import { KorbloWordmark } from '@/components/korblo-wordmark';
import { MapPin } from '@/components/map-pin';
import { ProductCard } from '@/components/product-card';
import { ListState } from '@/components/system-states';
import { AppText, DisplayText, Icon, SectionHeader } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, type Product, type PriceObservation } from '@/data/products';
import { observedRangeLabel, observedRangeText } from '@/lib/observed-date';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { coverageText, partialTotalLabel } from '@/lib/list-plan';
import { useListPlan } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

export function HomeHeader() {
  const { location, unreadCount } = useAppState();
  // Kurz, damit es auch mit großer Systemschrift in den Kopf passt: „70173 · 5 km“ bzw. „PLZ eingeben“.
  const where = location.plz || location.city;
  const place = where ? `${where} · ${location.radiusKm} km` : 'PLZ eingeben';
  return (
    <View style={{ paddingHorizontal: PAGE, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
        <KorbloWordmark height={27} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={where ? `Standort ${[location.plz, location.city].filter(Boolean).join(' ')}, ${location.radiusKm} Kilometer Umkreis` : 'Standort wählen, PLZ eingeben'}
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
            <AppText weight="extrabold" size={14} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flexShrink: 1 }}>
              {place}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unreadCount ? `Mitteilungen, ${unreadCount} ungelesen` : 'Mitteilungen'}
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
        {'Was kommt heute\nauf die Liste?'}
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
        {/* Sieht aus wie ein Suchfeld, ist aber ein Knopf: Die Tastatur öffnet erst die Suche, sonst blitzt sie hier auf. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Produkt oder Marke suchen"
          accessibilityHint="Öffnet die Suche"
          onPress={() => router.navigate({ pathname: '/suche', params: { focus: String(Date.now()) } })}
          style={{ flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={22} />
          <AppText size={16} color={Colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
            Milch, Nudeln, Kaffee …
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Barcode scannen"
          onPress={() => router.push('/scanner')}
          style={({ pressed }) => ({
            width: TOUCH,
            height: TOUCH,
            borderRadius: TOUCH / 2,
            backgroundColor: pressed ? Colors.actionPressed : Colors.action,
            alignItems: 'center',
            justifyContent: 'center',
          })}>
          <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

// Gelbe Korb-Karte: Markt und Summe aus dem Einkaufsplan der aktiven Liste (wie in der Liste).
export function HomeBasket() {
  const { cart, getStore } = useAppState();
  const { plan, products, loading } = useListPlan();
  const cardStyle = ({ pressed }: { pressed: boolean }) => ({
    marginHorizontal: PAGE,
    gap: 10,
    paddingVertical: Spacing.four,
    paddingHorizontal: 18,
    borderRadius: Radius.xl,
    backgroundColor: Colors.butter,
    opacity: pressed ? 0.85 : 1,
  });

  if (!cart.length || !plan) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Deine Liste ist noch leer. Produkte suchen"
        onPress={() => router.navigate('/suche')}
        style={cardStyle}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two }}>
          <AppText weight="extrabold" size={14}>Deine Liste</AppText>
          <AppText weight="extrabold" size={14} color={Colors.priceText}>Suchen ›</AppText>
        </View>
        <DisplayText size={22}>Noch ist deine Liste leer</DisplayText>
        <AppText size={14} style={{ lineHeight: 19 }}>
          Leg Milch, Brot & Co. auf die Liste – Korblo zeigt dir, wo dein Einkauf am günstigsten ist.
        </AppText>
      </Pressable>
    );
  }

  const count = cart.length;
  const header = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two }}>
      <AppText weight="extrabold" size={14} style={{ flexShrink: 1 }}>
        Deine Liste · {count} Artikel
      </AppText>
      <AppText weight="extrabold" size={14} color={Colors.priceText}>Zur Liste ›</AppText>
    </View>
  );

  if (loading || !plan.storeIds.length) {
    const text = loading ? 'Preise werden geladen …' : 'Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor.';
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Deine Liste, ${count} Artikel. ${text}`}
        onPress={() => router.navigate('/warenkorb')} style={cardStyle}>
        {header}
        <AppText size={14}>{text}</AppText>
      </Pressable>
    );
  }

  const names = plan.storeIds.map((id) => getStore(id).name).join(' + ');
  const nameOf = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? productTitle(product) : 'einen Artikel';
  };
  const dates = plan.items.flatMap((item) => item.observation ? [item.observation.observedAt] : []);
  const range = observedRangeText(dates);
  // „Am günstigsten bei“ nur, wenn der Markt alle Artikel führt (X4, wie die Liste und Web).
  const lead = plan.mode === 'split' ? 'Aufgeteilt auf' : plan.chosen ? 'Dein gewählter Markt' : plan.complete ? 'Am günstigsten bei' : 'Die meisten Artikel bei';
  const partial = partialTotalLabel(plan);
  const coverage = coverageText(plan, nameOf);
  // Mit Plus nennt der Tipp drei Märkte, wenn sie sich lohnen, sonst zwei.
  const splitTip = plan.threeTip ?? plan.splitTip;
  const tip = splitTip ? `${splitTip.storeIds.map((id) => getStore(id).name).join(' + ')} sparen ${formatEuro(splitTip.saving)} mehr` : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`Deine Liste, ${count} Artikel`, `${lead} ${names}, ca. ${formatEuro(plan.total)}${partial ? `, ${partial}` : ''}`, coverage, observedRangeLabel(dates), tip]
        .filter(Boolean).join('. ')}
      accessibilityHint="Öffnet deine Liste"
      onPress={() => router.navigate('/warenkorb')}
      style={cardStyle}>
      {header}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: Spacing.three, flexWrap: 'wrap' }}>
        <View style={{ flexShrink: 1 }}>
          <AppText size={14} style={{ lineHeight: 19 }}>{lead}</AppText>
          <AppText weight="extrabold" size={17} numberOfLines={2}>{names}</AppText>
          <AppText size={12} color={plan.complete ? Colors.textSecondary : Colors.warningText} style={{ marginTop: 2 }}>{coverage}</AppText>
        </View>
        {/* Summe, darunter rechts nur das Datum bzw. der Zeitraum der Beobachtungen. */}
        <View style={{ alignItems: 'flex-end' }}>
          <DisplayText size={36} style={{ lineHeight: 40 }}>{formatEuro(plan.total)}</DisplayText>
          {partial ? <AppText size={11} weight="bold" color={Colors.textSecondary}>{partial}</AppText> : null}
          {range ? <AppText size={11} color={Colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>{range}</AppText> : null}
        </View>
      </View>
      {tip ? (
        <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: Colors.background }}>
          <AppText weight="bold" size={13} color={Colors.green}>Tipp: {tip}</AppText>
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
                  borderWidth: isPlainCategory(category.id) ? 1 : 0,
                  borderColor: Colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <CategoryIcon id={category.id} size={26} />
              </View>
              <AppText weight="extrabold" size={11} numberOfLines={category.shortLabel.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ textAlign: 'center' }}>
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
  const { priceData, reloadPrices, storesFromOsm } = useAppState();
  // Ohne Standort zeigt die Startseite oben einen Hinweis „PLZ eingeben“ statt leerer Reihen.
  if (!storesFromOsm && !items.length) return null;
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
