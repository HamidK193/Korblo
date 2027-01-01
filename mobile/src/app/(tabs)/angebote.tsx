import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { categoryLabel, sortLabel } from '@/i18n/catalog-labels';
import { useLanguage } from '@/i18n/language';

import { FilterSheet } from '@/components/filter-sheet';
import { OfferAdCard } from '@/components/offer-ad-card';
import { ProductList } from '@/components/product-list';
import { ResultBar } from '@/components/result-bar';
import { ListState, OfflineBanner } from '@/components/system-states';
import { ContentTitle, SupportingText } from '@/components/ui';
import { Colors, PAGE, Spacing } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { useOfferAd } from '@/lib/offer-ad';
import { offerCategories, offerListing } from '@/lib/offers';
import { openStartGate } from '@/lib/start-gate';
import { useResultLayout } from '@/lib/result-layout';
import {
  activeFilterChips, DEFAULT_OFFER_SORT, OFFER_SORTS, withoutFilter, withoutFilters, type FilterLabels, type OfferListSort,
} from '@/lib/search-filters';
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
  const { language, t } = useLanguage();
  const { activeStoreIds, priceData, nearby, reloadPrices } = useAppState();
  const ad = useOfferAd(priceData);
  useEffect(() => openStartGate(), []);
  const top = useAndroidInsets().top;
  const [layout, setLayout] = useResultLayout();
  const [filters, setFilters] = useState<OfferFilters>(DEFAULTS);
  const [sheet, setSheet] = useState<'markets' | 'filter'>();

  // Gewählte Märkte (Mehrfachwahl), nur aktive; ohne Auswahl alle aktiven.
  const picked = filters.storeIds?.filter((id) => activeStoreIds.includes(id));
  const storeIds = picked?.length ? picked : activeStoreIds;
  const loadingFirstPrices = priceData.kind === 'demo' && priceData.reloading && !priceData.loadedAt;
  const all = loadingFirstPrices ? [] : offerListing(priceData, { nearby, storeIds, sort: filters.sort });
  const categoryCounts = offerCategories(all);
  // Eine Kategorie ohne Angebote in der neuen Auswahl gilt nicht mehr.
  const categoryId = categoryCounts.some(({ category }) => category.id === filters.categoryId) ? filters.categoryId : undefined;
  const offers = categoryId ? offerListing(priceData, { nearby, storeIds, sort: filters.sort, categoryId }) : all;
  const effective: OfferFilters = { ...filters, categoryId, storeIds: picked?.length ? picked : undefined };
  const chips = activeFilterChips(effective, LABELS);
  const failed = priceData.kind === 'offline' || (priceData.kind === 'cached' && !priceData.background);
  const countText = !offers.length && (priceData.reloading || failed) ? undefined : t(offers.length === 1 ? 'offers.one' : 'offers.count', { count: offers.length.toLocaleString(language) });
  const narrowed = Boolean(effective.storeIds || categoryId);

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: Colors.background }}>
      <View style={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.one, gap: Spacing.two }}>
        <ContentTitle kind="screenTitle">{t('tabs.offers')}</ContentTitle>
        <ResultBar count={countText} filterCount={chips.length} onOpenFilter={() => setSheet('filter')} layout={layout} onLayoutChange={setLayout}
          markets={{ storeIds: effective.storeIds, onPress: () => setSheet('markets') }}
          chips={chips} onRemove={(key) => setFilters(withoutFilter(filters, key, DEFAULTS))}
          onClearAll={() => setFilters(withoutFilters(effective, DEFAULTS, LABELS))} />
      </View>
      <ProductList
        items={offers.map(({ product, deal }) => ({ product, storeId: deal.storeId }))}
        layout={layout}
        storeIds={storeIds}
        offerAd={ad ? <OfferAdCard ad={ad} /> : undefined}
        header={<OfflineBanner loadingText={t('offers.loading')} />}
        onRefresh={reloadPrices}
        refreshing={priceData.reloading && !loadingFirstPrices}
        empty={priceData.reloading || failed ? null : narrowed ? (
          <ListState status="empty" title={t('offers.emptySelection')} text={t('offers.emptySelectionHelp')}
            onRetry={() => setFilters({ sort: filters.sort })} actionLabel={t('offers.showStores')} />
        ) : (
          <ListState status="empty" title={t('offers.empty')} text={t('offers.emptyHelp')}
            onRetry={reloadPrices} actionLabel={t('common.reload')} />
        )}
        footer={offers.length ? (
          <SupportingText>{t('price.branch')}</SupportingText>
        ) : null}
      />
      <FilterSheet visible={sheet === 'markets'} onClose={() => setSheet(undefined)} title={t('filter.markets')} resultLabel={countText}
        canReset={Boolean(effective.storeIds)} onReset={() => setFilters({ ...filters, storeIds: undefined })}
        markets={{ value: effective.storeIds, onChange: (ids) => setFilters({ ...filters, storeIds: ids }) }} />
      <FilterSheet visible={sheet === 'filter'} onClose={() => setSheet(undefined)} resultLabel={countText}
        canReset={chips.length > 0} onReset={() => setFilters(withoutFilters(effective, DEFAULTS, LABELS))}
        sort={{ options: OFFER_SORTS.map((option) => ({ ...option, label: sortLabel(option.key, option.label, t) ?? option.label })), value: filters.sort, onChange: (sort) => setFilters({ ...filters, sort }) }}
        category={{
          options: categoryCounts.map(({ category, count }) => ({ id: category.id, label: categoryLabel(category.id, category.label, language), count })),
          value: categoryId,
          onChange: (id) => setFilters({ ...filters, categoryId: id }),
        }} />
    </View>
  );
}
