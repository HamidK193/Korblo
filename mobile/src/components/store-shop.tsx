import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { PrimaryButton } from '@/components/settings';
import { AppText, DemoNotice, IconBadge, SectionHeader, StoreBadge } from '@/components/ui';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, inCategory, products, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { discountPercent, scopedToNearby } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useAppState } from '@/state/app-state';

const PAGE_SIZE = 24;
const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));

// Artikel mit beobachtetem Preis bei dieser Kette, nach Gang und Name sortiert.
export function productsAtStore(storeId: StoreId, items: Product[] = products): Product[] {
  return items
    .filter((product) => product.prices.some((price) => price.storeId === storeId))
    .sort((a, b) => (categoryOrder.get(a.categoryId) ?? 99) - (categoryOrder.get(b.categoryId) ?? 99)
      || productTitle(a).localeCompare(productTitle(b), 'de'));
}

function Chip({ label, selected, onPress, count }: { label: string; selected: boolean; onPress: () => void; count?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={{
        minHeight: 40, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: Inset.chipH, borderRadius: Radius.pill, borderWidth: 1,
        borderColor: selected ? Colors.inverse : Colors.border, backgroundColor: selected ? Colors.inverse : Colors.card,
      }}>
      <AppText weight="bold" size={13} color={selected ? Colors.onInverse : Colors.text}>{label}</AppText>
      {count !== undefined ? <AppText size={12} color={selected ? Colors.onInverse : Colors.textSecondary}>{count}</AppText> : null}
    </Pressable>
  );
}

// Markt-Ansicht: was Korblo bei dieser Kette beobachtet hat – kein vollständiges Sortiment.
export function StoreProducts({ storeId, storeName }: { storeId: StoreId; storeName: string }) {
  const { priceData, nearby } = useAppState();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState<string | undefined>();
  const [onlyDeals, setOnlyDeals] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  // priceData ändert sich, sobald echte Preise geladen sind; dann neu sammeln. Preise nur mit einer
  // Filiale des Händlers im Umkreis (Netto je Händler), je Kette der günstigste.
  const all = useMemo(
    () => productsAtStore(storeId, products.map((product) => scopedToNearby(product, nearby))),
    [storeId, priceData, nearby], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const priceAt = (product: Product) => product.prices.find((price) => price.storeId === storeId);
  const isDeal = (product: Product) => {
    const observation = priceAt(product);
    return Boolean(observation && discountPercent(observation));
  };
  const deals = all.filter(isDeal);
  const shown = all
    .filter((product) => !category || inCategory(product, category))
    .filter((product) => !onlyDeals || isDeal(product));
  const present = categories.filter((item) => all.some((product) => inCategory(product, item.id)));
  const cardWidth = Math.floor((Math.min(width, 700) - Spacing.four * 2 - Spacing.three) / 2);
  const choose = (next: string | undefined) => { setCategory(next); setLimit(PAGE_SIZE); };

  return (
    <View style={{ gap: Spacing.three }}>
      <SectionHeader title={`Bei ${storeName} beobachtet`}
        meta={all.length ? `${all.length} Artikel mit Preis · kein vollständiges Sortiment` : undefined} />
      {all.length ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two }}>
            <Chip label="Alle" selected={!category && !onlyDeals} onPress={() => { choose(undefined); setOnlyDeals(false); }} />
            {deals.length ? <Chip label="Angebote" count={deals.length} selected={onlyDeals} onPress={() => { setOnlyDeals(!onlyDeals); setLimit(PAGE_SIZE); }} /> : null}
            {present.map((item) => (
              <Chip key={item.id} label={item.shortLabel} selected={category === item.id}
                onPress={() => choose(category === item.id ? undefined : item.id)} />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three }}>
            {shown.slice(0, limit).map((product) => (
              <ProductCard key={product.id} product={product} width={cardWidth} storeId={storeId} />
            ))}
          </View>
          {!shown.length ? (
            <AppText size={14} color={Colors.textSecondary}>In dieser Auswahl gibt es bei {storeName} noch keine Preise.</AppText>
          ) : null}
          {shown.length > limit ? (
            <Pressable accessibilityRole="button" onPress={() => setLimit(limit + PAGE_SIZE)}
              style={{ minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
              <AppText weight="bold" size={14}>Weitere {Math.min(PAGE_SIZE, shown.length - limit)} von {shown.length - limit} zeigen</AppText>
            </Pressable>
          ) : null}
          {all.some((product) => priceAt(product)?.demo) ? <DemoNotice /> : null}
        </>
      ) : (
        <AppText size={14} color={Colors.textSecondary}>
          Für {storeName} liegen noch keine Preisbeobachtungen vor.
        </AppText>
      )}
    </View>
  );
}

// Startseite: Ketten im Umkreis als Logo-Chips, ein Tipp öffnet die Markt-Ansicht.
// Ohne Standort statt leerer Reihen ein klarer Weg: PLZ oder Ort eingeben.
export function HomeStores() {
  const { stores, location, storesFromOsm } = useAppState();
  const nearby = stores.filter((store) => store.branchCount > 0 && store.distanceKm <= location.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  if (!storesFromOsm) return <LocationPrompt />;
  if (!nearby.length) return null;
  return (
    <View style={{ gap: Spacing.two }}>
      <AppText weight="bold" size={13} color={Colors.textSecondary} style={{ paddingHorizontal: PAGE }}>In deiner Nähe</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two, paddingHorizontal: PAGE }}>
        {nearby.map((store) => (
          <Pressable key={store.id} accessibilityRole="button"
            accessibilityLabel={`${store.name}, ${store.distanceKm.toLocaleString('de-DE')} Kilometer`}
            accessibilityHint="Zeigt die Preise dieses Markts"
            onPress={() => router.push({ pathname: '/markt/[id]', params: { id: store.id } })}
            style={({ pressed }) => ({
              minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6, paddingRight: 12,
              borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border,
              backgroundColor: pressed ? Colors.tile : Colors.card,
            })}>
            <StoreBadge storeId={store.id} />
            <AppText weight="extrabold" size={13}>{store.name}</AppText>
            <AppText size={12} color={Colors.textSecondary}>{store.distanceKm.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km</AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function LocationPrompt() {
  return (
    <View style={{ marginHorizontal: PAGE, padding: Inset.card, gap: Spacing.three, borderRadius: Radius.large, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <IconBadge name={{ ios: 'mappin.circle', android: 'location_on', web: 'location_on' }} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="extrabold" size={16}>Wo kaufst du ein?</AppText>
          <AppText size={13} color={Colors.textSecondary}>Gib deine PLZ oder deinen Ort ein, dann siehst du die Preise der Märkte in deiner Nähe.</AppText>
        </View>
      </View>
      <PrimaryButton label="PLZ eingeben" onPress={() => router.push('/einstellungen/standort')} />
    </View>
  );
}
