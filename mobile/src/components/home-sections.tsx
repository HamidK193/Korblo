import { Link, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { CategoryIcon, categoryTint, isPlainCategory } from '@/components/category-icon';
import { KorbloWordmark } from '@/components/korblo-wordmark';
import { MapPin } from '@/components/map-pin';
import { ProductCard } from '@/components/product-card';
import { ProductImage } from '@/components/product-image';
import { OfflineBanner } from '@/components/system-states';
import { TutorialHint } from '@/components/tutorial';
import { AppText, Icon, IconBadge, SectionHeader, StoreBadge, type IconName } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { productTitle } from '@/lib/product-title';
import { useAppState } from '@/state/app-state';

// Höchstens so viele Karten je Reihe auf Start.
export const HOME_ROW_MAX = 12;
const NO_FAILED: ReadonlySet<string> = new Set();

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

// Eine Reihe zum Wischen mit höchstens 12 Karten; leere Reihen entfallen ganz. Virtualisiert, damit
// der Tabwechsel nicht auf alle Karten warten muss. Mit storeId zeigt die Karte den Preis dieses Markts.
// Lädt ein Bild nicht, verschwindet die Karte statt einer leeren Fläche (docs/APP_ABGLEICH.md „Start“).
export function HomeSlider({ title, meta, items, action, onAction }: {
  title: string; meta?: string; items: { product: Product; storeId?: StoreId }[]; action?: string; onAction?: () => void;
}) {
  const [failed, setFailed] = useState(NO_FAILED);
  const hide = (productId: string) => setFailed((current) => (current.has(productId) ? current : new Set(current).add(productId)));
  const shown = items.filter((item) => !failed.has(item.product.id)).slice(0, HOME_ROW_MAX);
  if (!shown.length) return null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: PAGE }}><SectionHeader title={title} meta={meta} action={action} onAction={onAction} /></View>
      <FlatList
        testID={`home-row-${title}`}
        horizontal
        data={shown}
        keyExtractor={(item) => item.product.id}
        renderItem={({ item }) => <SliderCard product={item.product} storeId={item.storeId} onImageError={hide} />}
        initialNumToRender={3}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: Spacing.three, paddingHorizontal: PAGE }}
      />
    </View>
  );
}

// Produkte ohne geladenen Preis (Favoriten und „Zuletzt angesehen“ mit has_price, aber ohne Preis im Umkreis)
// als ruhige Karte ohne Preis, damit man sie wieder öffnen kann; mit Preis die übliche Produktkarte.
function SliderCard({ product, storeId, onImageError }: { product: Product; storeId?: StoreId; onImageError: (productId: string) => void }) {
  if (product.prices.length) return <ProductCard product={product} storeId={storeId} onImageError={onImageError} />;
  const title = productTitle(product);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: product.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${product.packageSize}`}
      accessibilityHint="Öffnet das Produkt mit den Preisen je Markt."
      style={({ pressed }) => ({ width: 150, padding: 10, gap: 6, borderRadius: Radius.card, backgroundColor: Colors.card, opacity: pressed ? 0.85 : 1 })}>
      <ProductImage product={product} thumbnail iconSize={54} onImageError={() => onImageError(product.id)}
        style={{ height: 104, borderRadius: Radius.medium, backgroundColor: Colors.card }} />
      <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: 17 }}>{title}</AppText>
      {product.packageSize ? <AppText size={12} color={Colors.textSecondary}>{product.packageSize}</AppText> : null}
    </Pressable>
  );
}

// Zwei Karten untereinander: „Hilf mit“ (Kassenbon) und, nur mit Standort, „Märkte in deiner Nähe“
// mit den Logos der bis zu fünf nächsten Ketten und dem Weg zur Karte (wie die Website).
export function HomeTiles() {
  const { stores, location, storesFromOsm } = useAppState();
  const nearby = storesFromOsm
    ? stores.filter((store) => store.branchCount > 0 && store.distanceKm <= location.radiusKm).sort((a, b) => a.distanceKm - b.distanceKm)
    : [];
  return (
    <View style={{ paddingHorizontal: PAGE, gap: Spacing.three }}>
      <HomeTile tone={Colors.butterSoft} icon={{ ios: 'hand.raised', android: 'volunteer_activism', web: 'volunteer_activism' }} title="Hilf mit"
        text="Scanne deinen Kassenbon oder melde einen Preis. Gemeinsam gesammelte Preise machen Korblo für alle besser."
        action="Kassenbon scannen" onPress={() => router.push('/kassenbon')} />
      {nearby.length ? (
        <HomeTile tone={Colors.greenSoft} icon={{ ios: 'mappin.circle', android: 'location_on', web: 'location_on' }} title="Märkte in deiner Nähe"
          text={`${nearby.length} ${nearby.length === 1 ? 'Kette' : 'Ketten'} im Umkreis von ${location.radiusKm}\u00a0km`}
          action="Karte zeigen" onPress={() => router.push('/einstellungen/standort')}>
          <View accessible accessibilityLabel={`Nächste Märkte: ${nearby.slice(0, 5).map((store) => store.name).join(', ')}`}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {nearby.slice(0, 5).map((store) => <StoreBadge key={store.id} storeId={store.id} />)}
          </View>
        </HomeTile>
      ) : null}
    </View>
  );
}

function HomeTile({ tone, icon, title, text, action, onPress, children }: {
  tone: string; icon: IconName; title: string; text: string; action: string; onPress: () => void; children?: ReactNode;
}) {
  return (
    <View style={{ gap: Spacing.two, padding: Spacing.four, borderRadius: Radius.large, backgroundColor: tone }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <IconBadge name={icon} size={36} />
        <AppText weight="extrabold" size={16} accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</AppText>
      </View>
      <AppText size={13} color={Colors.textSecondary} style={{ lineHeight: 18 }}>{text}</AppText>
      {children}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => ({
          alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 18, marginTop: 2,
          borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border, backgroundColor: pressed ? Colors.tile : Colors.card,
        })}>
        <AppText weight="extrabold" size={15}>{action}</AppText>
      </Pressable>
    </View>
  );
}

// Kurzer Fußbereich: eine Zeile zu den Quellen, die Pflicht-Nennungen stehen auf „Datenquellen“.
export function HomeFooter() {
  return (
    <View style={{ paddingHorizontal: PAGE, marginTop: Spacing.two }}>
      <AppText size={12} color={Colors.textSecondary} style={{ lineHeight: 17 }}>
        Preise sind Beobachtungen mit Datum. Quellen: Open Prices, Händlerprospekte, Meldungen, OpenStreetMap, Open Food Facts.
      </AppText>
      <Pressable onPress={() => router.push('/einstellungen/datenquellen')} accessibilityRole="link" hitSlop={4}
        style={{ alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center' }}>
        <AppText size={13} weight="bold" style={{ textDecorationLine: 'underline' }}>Datenquellen und Lizenzen</AppText>
      </Pressable>
    </View>
  );
}

// Höchstens eine Hinweis-Karte auf Start, in dieser Reihenfolge: Standort fehlt, keine Märkte,
// Daten nicht frisch (die eine Daten-Hinweiskarte), sonst einmal die kurze Einführung.
export function HomeNotice() {
  const { storesFromOsm, activeStoreIds, priceData } = useAppState();
  if (!storesFromOsm) {
    return (
      // Kein Versprechen „Preise in deiner Nähe“ (docs/MARKETING.md, Abschnitt 1): genannt wird, was der Standort bringt.
      <NoticeCard title="Standort festlegen" text="Gib deine PLZ ein, dann zeigt Korblo die Märkte in deiner Nähe. Ohne Standort siehst du Preise aus ganz Deutschland."
        action="PLZ eingeben" onPress={() => router.push('/einstellungen/standort')} />
    );
  }
  if (!activeStoreIds.length) {
    return (
      <NoticeCard title="Keine Märkte gewählt" text="Wähle die Märkte, in denen du einkaufst."
        action="Märkte wählen" onPress={() => router.push('/einstellungen/maerkte')} />
    );
  }
  const dataOk = priceData.kind === 'live' || (priceData.kind === 'cached' && priceData.background);
  if (!dataOk) return <OfflineBanner style={{ marginHorizontal: PAGE }} />;
  return <TutorialHint />;
}

function NoticeCard({ title, text, action, onPress }: { title: string; text: string; action: string; onPress: () => void }) {
  return (
    <View style={{ marginHorizontal: PAGE, gap: Spacing.two, padding: Spacing.four, borderRadius: Radius.large, backgroundColor: Colors.butterSoft }}>
      <AppText weight="extrabold" size={15} accessibilityRole="header">{title}</AppText>
      <AppText size={13} color={Colors.textSecondary} style={{ lineHeight: 18 }}>{text}</AppText>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => ({
          alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 18, marginTop: 2,
          borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : Colors.action,
        })}>
        <AppText weight="extrabold" size={15} color="#FFFFFF">{action}</AppText>
      </Pressable>
    </View>
  );
}
