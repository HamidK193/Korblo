import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';

import { FilterSheet } from '@/components/filter-sheet';
import { ProductList } from '@/components/product-list';
import { ResultBar } from '@/components/result-bar';
import { AppText, SectionHeader } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, inCategory, products, productsFor, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { discountPercent, scopedToNearby } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useResultLayout } from '@/lib/result-layout';
import { activeFilterChips, withoutFilter, withoutFilters, type FilterLabels } from '@/lib/search-filters';
import { useAppState } from '@/state/app-state';

const PAGE_SIZE = 24;
const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));

// Artikel mit beobachtetem Preis bei dieser Kette, nach Gang und Name sortiert.
export function productsAtStore(storeId: StoreId, items: readonly Product[] = products): Product[] {
  return items
    .filter((product) => product.prices.some((price) => price.storeId === storeId))
    .sort((a, b) => (categoryOrder.get(a.categoryId) ?? 99) - (categoryOrder.get(b.categoryId) ?? 99)
      || productTitle(a).localeCompare(productTitle(b), 'de'));
}

// Artikel einer Kette zum Preisstand `priceData` (neues Objekt bei neuen Preisen), nur mit einer Filiale des
// Händlers im Umkreis (Netto je Händler), je Kette der günstigste.
function storeAssortment(priceData: unknown, storeId: StoreId, nearby: ReadonlySet<string> | null): Product[] {
  return productsAtStore(storeId, productsFor(priceData).map((product) => scopedToNearby(product, nearby)));
}

type StoreFilters = { onlyDeals: boolean; categoryId?: string };
const DEFAULTS: StoreFilters = { onlyDeals: false };
const LABELS: FilterLabels = {};

// Markt-Ansicht: was Korblo bei dieser Kette beobachtet hat – kein vollständiges Sortiment. Die ganze Seite ist
// eine virtualisierte Liste: `header` (Filiale) steht darüber, `footer` (Karte, Öffnungszeiten) darunter.
export function StoreProducts({ storeId, storeName, header, footer }: {
  storeId: StoreId; storeName: string; header?: ReactElement; footer?: ReactElement;
}) {
  const { priceData, nearby } = useAppState();
  const [layout, setLayout] = useResultLayout();
  const [filters, setFilters] = useState<StoreFilters>(DEFAULTS);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const all = storeAssortment(priceData, storeId, nearby);
  const isDeal = (product: Product) => Boolean(discountPercent(product.prices.find((price) => price.storeId === storeId)));
  const shown = all
    .filter((product) => !filters.categoryId || inCategory(product, filters.categoryId))
    .filter((product) => !filters.onlyDeals || isDeal(product));
  const present = categories
    .map((category) => ({ id: category.id, label: category.label, count: all.filter((product) => inCategory(product, category.id)).length }))
    .filter((item) => item.count > 0);
  const chips = activeFilterChips(filters, LABELS);
  const change = (next: StoreFilters) => {
    setFilters(next);
    setLimit(PAGE_SIZE);
  };
  const count = `${shown.length.toLocaleString('de-DE')} Artikel`;

  return (
    <>
      <ProductList
        items={shown.slice(0, limit).map((product) => ({ product, storeId }))}
        layout={layout}
        storeIds={[storeId]}
        hideChain
        header={(
          <View style={{ gap: Spacing.four }}>
            {header}
            <SectionHeader title={`Bei ${storeName} beobachtet`} meta={all.length ? 'Kein vollständiges Sortiment' : undefined} />
            {all.length ? (
              <ResultBar count={count} filterCount={chips.length} onOpenFilter={() => setSheetOpen(true)} layout={layout} onLayoutChange={setLayout}
                chips={chips} onRemove={(key) => change(withoutFilter(filters, key, DEFAULTS))} onClearAll={() => change(withoutFilters(filters, DEFAULTS, LABELS))} />
            ) : (
              <AppText size={14} color={Colors.textSecondary}>Für {storeName} liegen noch keine Preisbeobachtungen vor.</AppText>
            )}
          </View>
        )}
        empty={all.length ? <AppText size={14} color={Colors.textSecondary}>In dieser Auswahl gibt es bei {storeName} noch keine Preise.</AppText> : null}
        footer={(
          <View style={{ gap: Spacing.five }}>
            {shown.length > limit ? (
              <Pressable accessibilityRole="button" onPress={() => setLimit(limit + PAGE_SIZE)}
                style={{ minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
                <AppText weight="bold" size={14}>Weitere {Math.min(PAGE_SIZE, shown.length - limit)} von {shown.length - limit} zeigen</AppText>
              </Pressable>
            ) : null}
            {footer}
          </View>
        )}
      />
      <FilterSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} resultLabel={count}
        canReset={chips.length > 0} onReset={() => change(DEFAULTS)}
        category={{ options: present, value: filters.categoryId, onChange: (id) => change({ ...filters, categoryId: id }) }}
        properties={[{
          key: 'onlyDeals', label: 'Nur Angebote', hint: 'Aktions- oder Streichpreis', value: filters.onlyDeals,
          onChange: (value) => change({ ...filters, onlyDeals: value }),
        }]} />
    </>
  );
}
