import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { CategoryIcon } from '@/components/category-icon';
import { ProductCard } from '@/components/product-card';
import { ListState } from '@/components/system-states';
import { AppText, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { categories, inCategory, products } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { compareOffers, scopedToNearby, type OfferSort } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

const SORTS: { value: OfferSort; label: string }[] = [
  { value: 'neu', label: 'Neueste zuerst' },
  { value: 'rabatt', label: 'Höchster Rabatt' },
];

export default function OffersScreen() {
  const { activeStoreIds, stores, priceData, reloadPrices, nearby } = useAppState();
  const { width } = useWindowDimensions();
  const top = useAndroidInsets().top;
  const [storeFilter, setStoreFilter] = useState<StoreId | undefined>();
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>();
  // Standard: die neuesten Rabatte zuerst (Betreiberentscheidung 08.12.2026).
  const [sort, setSort] = useState<OfferSort>('neu');
  const cardWidth = (width - Spacing.four * 2 - Spacing.three) / 2;

  // Ein Angebot je Produkt: im gewaehlten Markt oder das guenstigste aktive Angebot.
  // Sortiert nach Datum (neueste zuerst) oder Rabatt; die Kategorie-Chips grenzen ein.
  // Preise nur mit einer Filiale des Händlers im Umkreis (Netto je Händler).
  const inStore = products
    .map((product) => scopedToNearby(product, nearby))
    .map((product) => {
      const deals = product.prices.filter(
        (price) => price.regularPrice && activeStoreIds.includes(price.storeId) && (!storeFilter || price.storeId === storeFilter),
      );
      const deal = deals.sort((a, b) => a.price - b.price)[0];
      return deal ? { product, deal } : undefined;
    })
    .filter((item) => item !== undefined)
    .sort((a, b) => compareOffers(a.deal, b.deal, sort));
  // Nur Kategorien mit Angeboten im gewählten Markt, mit Anzahl.
  const categoryChips = categories
    .map((category) => ({ category, count: inStore.filter(({ product }) => inCategory(product, category.id)).length }))
    .filter((item) => item.count > 0);
  const activeCategory = categoryChips.some(({ category }) => category.id === categoryFilter) ? categoryFilter : undefined;
  const offers = activeCategory ? inStore.filter(({ product }) => inCategory(product, activeCategory)) : inStore;

  const chip = (key: string, selected: boolean, onPress: () => void, content: React.ReactNode, label?: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: Inset.chipH,
        paddingVertical: Inset.chipV,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: selected ? Colors.inverse : Colors.border,
        backgroundColor: selected ? Colors.inverse : Colors.card,
      }}>
      {content}
    </Pressable>
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: Colors.background }} contentContainerStyle={{ paddingTop: top, paddingBottom: Spacing.six, gap: Spacing.four }}>
      <AppText size={14} color={Colors.textSecondary} style={{ paddingHorizontal: Spacing.four }}>
        Beobachtete Angebote · {offers.length} Artikel
      </AppText>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two, paddingHorizontal: Spacing.four }}>
        {chip('alle', !storeFilter, () => setStoreFilter(undefined), (
          <AppText weight="bold" size={13} color={!storeFilter ? Colors.onInverse : Colors.text}>
            Alle
          </AppText>
        ))}
        {stores
          .filter((store) => activeStoreIds.includes(store.id))
          .map((store) =>
            chip(store.id, storeFilter === store.id, () => setStoreFilter(storeFilter === store.id ? undefined : store.id), (
              <>
                <StoreBadge storeId={store.id} />
                <AppText weight="bold" size={13} color={storeFilter === store.id ? Colors.onInverse : Colors.text}>
                  {store.name}
                </AppText>
              </>
            )),
          )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: Spacing.two, paddingHorizontal: Spacing.four }}>
        {SORTS.map((option) => chip(`sort-${option.value}`, sort === option.value, () => setSort(option.value), (
          <AppText weight="bold" size={13} color={sort === option.value ? Colors.onInverse : Colors.text}>{option.label}</AppText>
        )))}
      </View>


      {categoryChips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two, paddingHorizontal: Spacing.four }}>
          {chip('kategorie-alle', !activeCategory, () => setCategoryFilter(undefined), (
            <AppText weight="bold" size={13} color={!activeCategory ? Colors.onInverse : Colors.text}>Alle Kategorien</AppText>
          ))}
          {categoryChips.map(({ category, count }) => {
            const selected = activeCategory === category.id;
            return chip(`kategorie-${category.id}`, selected, () => setCategoryFilter(selected ? undefined : category.id), (
              <>
                <CategoryIcon id={category.id} size={16} color={selected ? Colors.onInverse : Colors.text} />
                <AppText weight="bold" size={13} color={selected ? Colors.onInverse : Colors.text}>
                  {category.shortLabel} · {count}
                </AppText>
              </>
            ), `${category.label}, ${count} Angebote`);
          })}
        </ScrollView>
      ) : null}

      {offers.length === 0 ? (
        <ListState
          status={priceData.kind === 'offline' || priceData.kind === 'cached' ? 'offline' : 'empty'}
          title="Keine Angebotsbeobachtungen"
          text="Für diesen Markt liegen keine Angebotsbeobachtungen vor."
          loadedAt={priceData.loadedAt}
          onRetry={reloadPrices}
          actionLabel="Erneut laden"
        />
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, paddingHorizontal: Spacing.four, rowGap: Spacing.five }}>
        {offers.map(({ product, deal }) => (
          <ProductCard key={product.id} product={product} width={cardWidth} storeId={deal.storeId} />
        ))}
      </View>

      <AppText size={12} color={Colors.textSecondary} style={{ paddingHorizontal: Spacing.four }}>
        Preise sind Beobachtungen zum angegebenen Stand. Aktionen können inzwischen beendet sein.
      </AppText>
    </ScrollView>
  );
}
