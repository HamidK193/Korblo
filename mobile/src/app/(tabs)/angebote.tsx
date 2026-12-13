import { useState } from 'react';
import { View } from 'react-native';

import { FilterSheet } from '@/components/filter-sheet';
import { ProductList } from '@/components/product-list';
import { ResultBar } from '@/components/result-bar';
import { ListState, OfflineBanner } from '@/components/system-states';
import { AppText, DisplayText } from '@/components/ui';
import { Colors, PAGE, Spacing } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { offerCategories, offerListing } from '@/lib/offers';
import { useResultLayout } from '@/lib/result-layout';
import {
  activeFilterChips, DEFAULT_OFFER_SORT, OFFER_SORTS, withoutFilter, withoutFilters, type FilterLabels, type OfferListSort,
} from '@/lib/search-filters';
import { offerCountText } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

type OfferFilters = { sort: OfferListSort; categoryId?: string; storeIds?: StoreId[] };
const DEFAULTS: OfferFilters = { sort: DEFAULT_OFFER_SORT };
// Die Märkte haben eine eigene Pille; im „Filter (n)“ zählen nur Sortierung und Kategorie.
const LABELS: FilterLabels = {
  defaultSort: DEFAULT_OFFER_SORT,
  sortLabel: (key) => OFFER_SORTS.find((option) => option.key === key)?.label,
  markets: false,
};

// Tab „Angebote“: Titel fest oben, darunter eine kompakte Zeile mit Anzahl, Märkte-Pille (klappt erst beim
// Tippen auf), „Filter (n)“ mit Sortierung und Kategorie und dem Umschalter Kacheln ↔ Liste.
export default function OffersScreen() {
  const { activeStoreIds, priceData, nearby, reloadPrices } = useAppState();
  const top = useAndroidInsets().top;
  const [layout, setLayout] = useResultLayout();
  const [filters, setFilters] = useState<OfferFilters>(DEFAULTS);
  const [sheet, setSheet] = useState<'markets' | 'filter'>();

  // Gewählte Märkte (Mehrfachwahl), nur aktive; ohne Auswahl alle aktiven.
  const picked = filters.storeIds?.filter((id) => activeStoreIds.includes(id));
  const storeIds = picked?.length ? picked : activeStoreIds;
  const all = offerListing(priceData, { nearby, storeIds, sort: filters.sort });
  const categoryCounts = offerCategories(all);
  // Eine Kategorie ohne Angebote in der neuen Auswahl gilt nicht mehr.
  const categoryId = categoryCounts.some(({ category }) => category.id === filters.categoryId) ? filters.categoryId : undefined;
  const offers = categoryId ? offerListing(priceData, { nearby, storeIds, sort: filters.sort, categoryId }) : all;
  const effective: OfferFilters = { ...filters, categoryId, storeIds: picked?.length ? picked : undefined };
  const chips = activeFilterChips(effective, LABELS);
  const countText = offerCountText(offers.length);
  const narrowed = Boolean(effective.storeIds || categoryId);

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: Colors.background }}>
      <View style={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.one, gap: Spacing.two }}>
        <DisplayText size={28} accessibilityRole="header" style={{ lineHeight: 31 }}>Angebote</DisplayText>
        <ResultBar count={countText} filterCount={chips.length} onOpenFilter={() => setSheet('filter')} layout={layout} onLayoutChange={setLayout}
          markets={{ storeIds: effective.storeIds, onPress: () => setSheet('markets') }}
          chips={chips} onRemove={(key) => setFilters(withoutFilter(filters, key, DEFAULTS))}
          onClearAll={() => setFilters(withoutFilters(effective, DEFAULTS, LABELS))} />
      </View>
      <ProductList
        items={offers.map(({ product, deal }) => ({ product, storeId: deal.storeId }))}
        layout={layout}
        storeIds={storeIds}
        header={<OfflineBanner />}
        empty={narrowed ? (
          <ListState status="empty" title="Keine Angebote bei dieser Auswahl" text="In diesen Märkten liegen gerade keine Angebotsbeobachtungen vor."
            onRetry={() => setFilters(DEFAULTS)} actionLabel="Alle Märkte zeigen" />
        ) : (
          <ListState status={priceData.kind === 'offline' || priceData.kind === 'cached' ? 'offline' : 'empty'} title="Keine Angebotsbeobachtungen"
            text="Gerade liegen keine Angebote in deinen Märkten vor." loadedAt={priceData.loadedAt} onRetry={reloadPrices} actionLabel="Erneut laden" />
        )}
        footer={offers.length ? (
          <AppText size={12} color={Colors.textSecondary}>Preise sind Beobachtungen mit Datum und können im Markt abweichen.</AppText>
        ) : null}
      />
      <FilterSheet visible={sheet === 'markets'} onClose={() => setSheet(undefined)} title="Märkte" resultLabel={countText}
        canReset={Boolean(effective.storeIds)} onReset={() => setFilters({ ...filters, storeIds: undefined })}
        markets={{ value: effective.storeIds, onChange: (ids) => setFilters({ ...filters, storeIds: ids }) }} />
      <FilterSheet visible={sheet === 'filter'} onClose={() => setSheet(undefined)} resultLabel={countText}
        canReset={chips.length > 0} onReset={() => setFilters(withoutFilters(effective, DEFAULTS, LABELS))}
        sort={{ options: OFFER_SORTS, value: filters.sort, onChange: (sort) => setFilters({ ...filters, sort }) }}
        category={{
          options: categoryCounts.map(({ category, count }) => ({ id: category.id, label: category.label, count })),
          value: categoryId,
          onChange: (id) => setFilters({ ...filters, categoryId: id }),
        }} />
    </View>
  );
}
