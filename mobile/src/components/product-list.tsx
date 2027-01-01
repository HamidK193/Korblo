import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { FlatList, Platform, useWindowDimensions, View } from 'react-native';

import { ProductCard, shownPrice } from '@/components/product-card';
import { SearchResultRow } from '@/components/search-result-row';
import { SecondaryButton } from '@/components/settings';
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
  | { key: string; type: 'heading' }
  | { key: string; type: 'after-preview'; content: ReactElement }
  | { key: string; type: 'offer-ad'; content: ReactElement }
  | { key: string; type: 'more'; group: ListGroup; hidden: number };

// Gruppen der Suche (UX v3, docs/UX_V3_EINFACH.md „Suche“): Artikel mit Preis in deinen Märkten und solche mit Preis
// nur anderswo. Je Gruppe zuerst `limit` Treffer, darunter „Mehr zeigen“; `more`: der Server hat weitere Artikel.
export type ListGroup = 'items' | 'unpriced';
export type ListGroups = {
  limit: number;
  open: ReadonlySet<ListGroup>;
  more: boolean;
  onMore: (group: ListGroup) => void;
  afterPreview?: ReactElement;
};

// Artikel ganz ohne Preis kommen seit 14.12.2026 in keine Liste (lib/unpriced.ts); hier stehen nur noch die mit
// einem Preis in anderen Märkten.
export const UNPRICED_HEADING = 'Weitere Artikel ohne Preis in deinen Märkten';

// Zellen der virtualisierten Liste. Kacheln stehen paarweise in einer Zelle (zwei Spalten), damit die Artikel
// ohne Preis in den gewählten Märkten darunter als ganze Zeilen mit Überschrift folgen können und trotzdem
// virtualisiert bleiben.
export function listCells(items: readonly ListEntry[], unpriced: readonly ListEntry[], layout: ResultLayout, groups?: ListGroups, offerAd?: ReactElement): Cell[] {
  const rows = (entries: readonly ListEntry[]): Cell[] => entries.map((entry) => ({ key: `row:${entry.product.id}`, type: 'row', entry }));
  if (groups) {
    const firstGroup = items.length ? 'items' : 'unpriced';
    const part = (group: ListGroup, entries: readonly ListEntry[], remote: boolean): Cell[] => {
      const open = groups.open.has(group);
      const preview = entries.slice(0, groups.limit);
      const hidden = open ? 0 : entries.length - preview.length;
      const cells = rows(preview);
      if (group === firstGroup && preview.length && groups.afterPreview) {
        cells.push({ key: 'after-preview', type: 'after-preview', content: groups.afterPreview });
      }
      if (open) cells.push(...rows(entries.slice(groups.limit)));
      else if (hidden > 0 || (remote && preview.length)) cells.push({ key: `more:${group}`, type: 'more', group, hidden });
      return cells;
    };
    const heading: Cell[] = items.length && unpriced.length ? [{ key: 'heading', type: 'heading' }] : [];
    return [...part('items', items, groups.more), ...heading, ...part('unpriced', unpriced, groups.more)];
  }
  const cells = layout === 'list' ? rows(items) : [];
  if (layout === 'grid') {
    for (let index = 0; index < items.length; index += 2) {
      const entries = items.slice(index, index + 2);
      cells.push({ key: `tiles:${entries.map((entry) => entry.product.id).join('|')}`, type: 'tiles', entries });
    }
    if (items.length && unpriced.length) cells.push({ key: 'heading', type: 'heading' });
  }
  if (offerAd && items.length >= 10) {
    cells.splice(layout === 'list' ? 8 : 4, 0, { key: 'offer-ad', type: 'offer-ad', content: offerAd });
  }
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
  onRefresh?: () => void;
  refreshing?: boolean;
  onEndReached?: () => void;
  hideChain?: boolean;
  // Märkte für den günstigsten Preis; Standard: die aktiven Märkte.
  storeIds?: readonly StoreId[];
  onOpen?: (product: Product) => void;
  showSearchKind?: boolean;
  // „Vergleichbar: … ab …“ für Artikel ohne Preis (Suche).
  comparableFor?: (product: Product) => ComparableBasic | undefined;
  // Nur Suche: Gruppen mit „Mehr zeigen“ (immer als Liste).
  groups?: ListGroups;
  // Nur Angebote: vollbreite Anzeige nach dem achten Produkt.
  offerAd?: ReactElement;
};

// Lange Listen der Suche, Angebote, Kategorie und Markt als FlatList: nur sichtbare Zellen werden gezeichnet.
export function ProductList({ items, unpriced = [], layout, header, footer, empty, onEndReached, hideChain, storeIds, onOpen, comparableFor, groups, offerAd, showSearchKind, onRefresh, refreshing }: Props) {
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((Math.min(width, 700) - PAGE * 2 - Spacing.three) / 2);
  const cells = listCells(items, unpriced, layout, groups, offerAd);
  const renderItem = ({ item }: { item: Cell }) => {
    if (item.type === 'heading') return <Kicker style={{ marginTop: Spacing.two }}>{UNPRICED_HEADING}</Kicker>;
    if (item.type === 'after-preview' || item.type === 'offer-ad') return item.content;
    if (item.type === 'more') {
      return <SecondaryButton label={item.hidden > 0 ? `Mehr zeigen (${item.hidden})` : 'Mehr zeigen'} onPress={() => groups?.onMore(item.group)} />;
    }
    if (item.type === 'row') {
      return <ProductRow entry={item.entry} storeIds={storeIds} hideChain={hideChain} onOpen={onOpen} comparableFor={comparableFor} showSearchKind={showSearchKind} />;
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
      onRefresh={onRefresh}
      refreshing={refreshing}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      // In der Vorschau beide Gruppen mit Überschrift, „Mehr zeigen“ und möglichen Suchvorschlägen zeichnen.
      initialNumToRender={groups ? groups.limit * 2 + 3 + Number(Boolean(groups.afterPreview)) : 6}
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
function ProductRow({ entry, storeIds, hideChain, onOpen, comparableFor, showSearchKind }: {
  entry: ListEntry; storeIds?: readonly StoreId[]; hideChain?: boolean;
  onOpen?: (product: Product) => void; comparableFor?: (product: Product) => ComparableBasic | undefined; showSearchKind?: boolean;
}) {
  const { addToCart, activeStoreIds, nearby } = useAppState();
  const { product, storeId } = entry;
  const open = (id: string) => router.push({ pathname: '/produkt/[id]', params: { id } });
  return (
    <SearchResultRow product={product} hideChain={hideChain} showSearchKind={showSearchKind}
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
