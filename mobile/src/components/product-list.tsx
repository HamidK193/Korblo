import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { FlatList, Platform, useWindowDimensions, View } from 'react-native';

import { ProductCard, shownPrice } from '@/components/product-card';
import { SearchResultRow } from '@/components/search-result-row';
import { Kicker } from '@/components/ui';
import { Colors, PAGE, Spacing } from '@/constants/theme';
import type { Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { isBasicTypeId } from '@/lib/basics';
import type { ResultLayout } from '@/lib/result-layout';
import type { ComparableBasic } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

// Ein Eintrag der Liste; mit storeId zeigt er den Preis dieses Markts (Angebote, Markt-Seite).
export type ListEntry = { product: Product; storeId?: StoreId };

type Cell =
  | { key: string; type: 'tiles'; entries: ListEntry[] }
  | { key: string; type: 'row'; entry: ListEntry }
  | { key: string; type: 'heading' };

// Artikel ganz ohne Preis kommen seit 14.12.2026 in keine Liste (lib/unpriced.ts); hier stehen nur noch die mit
// einem Preis in anderen Märkten.
export const UNPRICED_HEADING = 'Weitere Artikel ohne Preis in deinen Märkten';

// Zellen der virtualisierten Liste. Kacheln stehen paarweise in einer Zelle (zwei Spalten), damit die Artikel
// ohne Preis in den gewählten Märkten darunter als ganze Zeilen mit Überschrift folgen können und trotzdem
// virtualisiert bleiben.
export function listCells(items: readonly ListEntry[], unpriced: readonly ListEntry[], layout: ResultLayout): Cell[] {
  const rows = (entries: readonly ListEntry[]): Cell[] => entries.map((entry) => ({ key: `row:${entry.product.id}`, type: 'row', entry }));
  if (layout === 'list') return rows([...items, ...unpriced]);
  const cells: Cell[] = [];
  for (let index = 0; index < items.length; index += 2) {
    const entries = items.slice(index, index + 2);
    cells.push({ key: `tiles:${entries.map((entry) => entry.product.id).join('|')}`, type: 'tiles', entries });
  }
  if (items.length && unpriced.length) cells.push({ key: 'heading', type: 'heading' });
  return [...cells, ...rows(unpriced)];
}

type Props = {
  // Artikel mit Preis (Kacheln oder Zeilen).
  items: readonly ListEntry[];
  // Artikel ohne Preis in den gewählten Märkten: immer als Zeilen, in der Kachel-Ansicht unter UNPRICED_HEADING.
  unpriced?: readonly ListEntry[];
  layout: ResultLayout;
  header?: ReactElement | null;
  footer?: ReactElement | null;
  empty?: ReactElement | null;
  onEndReached?: () => void;
  hideChain?: boolean;
  // Märkte für den günstigsten Preis; Standard: die aktiven Märkte.
  storeIds?: readonly StoreId[];
  onOpen?: (product: Product) => void;
  // „Vergleichbar: … ab …“ für Artikel ohne Preis (Suche).
  comparableFor?: (product: Product) => ComparableBasic | undefined;
};

// Lange Listen der Suche, Angebote, Kategorie und Markt als FlatList: nur sichtbare Zellen werden gezeichnet.
export function ProductList({ items, unpriced = [], layout, header, footer, empty, onEndReached, hideChain, storeIds, onOpen, comparableFor }: Props) {
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((Math.min(width, 700) - PAGE * 2 - Spacing.three) / 2);
  const cells = listCells(items, unpriced, layout);
  const renderItem = ({ item }: { item: Cell }) => {
    if (item.type === 'heading') return <Kicker style={{ marginTop: Spacing.two }}>{UNPRICED_HEADING}</Kicker>;
    if (item.type === 'row') {
      return <ProductRow entry={item.entry} storeIds={storeIds} hideChain={hideChain} onOpen={onOpen} comparableFor={comparableFor} />;
    }
    return (
      <View style={{ flexDirection: 'row', gap: Spacing.three }}>
        {item.entries.map(({ product, storeId }) => (
          <ProductCard key={product.id} product={product} width={tileWidth} storeId={storeId} storeIds={storeIds} hideChain={hideChain} onOpen={onOpen} />
        ))}
      </View>
    );
  };
  return (
    <FlatList
      key={layout}
      data={cells}
      keyExtractor={(cell) => cell.key}
      renderItem={renderItem}
      ListHeaderComponent={header ?? undefined}
      ListFooterComponent={footer ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      removeClippedSubviews={Platform.OS === 'android'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.two, paddingBottom: Spacing.six, gap: Spacing.three }}
    />
  );
}

// Zeile mit dem gezeigten Preis wie auf der Kachel; Tippen öffnet das Produkt, „+“ legt es in den Korb.
function ProductRow({ entry, storeIds, hideChain, onOpen, comparableFor }: {
  entry: ListEntry; storeIds?: readonly StoreId[]; hideChain?: boolean;
  onOpen?: (product: Product) => void; comparableFor?: (product: Product) => ComparableBasic | undefined;
}) {
  const { addToCart, activeStoreIds, nearby } = useAppState();
  const { product, storeId } = entry;
  const open = (id: string) => router.push({ pathname: '/produkt/[id]', params: { id } });
  return (
    <SearchResultRow product={product} hideChain={hideChain}
      observation={shownPrice(product, { storeId, storeIds: storeIds ?? activeStoreIds, nearby })}
      comparable={comparableFor?.(product)}
      onPress={() => {
        onOpen?.(product);
        open(product.id);
      }}
      onAdd={() => addToCart(product.id)}
      onOpenComparable={open}
      onReport={isBasicTypeId(product.id) ? undefined : () => router.push({ pathname: '/preis-melden/[id]', params: { id: product.id } })} />
  );
}
