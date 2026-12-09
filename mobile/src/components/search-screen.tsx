import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SearchFilterSheet, type SearchFilters } from '@/components/search-filter-sheet';
import { SearchResultRow } from '@/components/search-result-row';
import { ListState, OfflineBanner } from '@/components/system-states';
import { AppText, DemoNotice, ObservedDate, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, getProduct, type Product, type PriceObservation } from '@/data/products';
import { basicTypeProduct, useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import { isBasicTypeId, loadAllBasicOffers, loadBasicSummaries, searchBasics, type BasicSummary } from '@/lib/basics';
import { cheapestPrice, formatKm, scopedToNearby } from '@/lib/pricing';
import { groupByMarket } from '@/lib/search-results';
import { isBioProduct, isOfferPrice, searchComparator } from '@/lib/search-filters';
import { comparableBasic, lowestBasicOffers, resultCountText, sortPricedFirst, type LowestBasicOffer } from '@/lib/unpriced';
import { useCatalogSearch } from '@/lib/use-catalog-search';
import { useAppState } from '@/state/app-state';

const DEFAULT: SearchFilters = { sort: 'empfohlen', onlyDeals: false, onlyBio: false, onlyBasics: false, storeIds: undefined };
type Row = { key: string; product?: Product; observation?: PriceObservation; group?: ReturnType<typeof groupByMarket>[number] };

export default function SearchScreen({ initialCategory }: { initialCategory?: string }) {
  const params = useLocalSearchParams<{ q?: string; kategorie?: string; focus?: string }>();
  const state = useAppState();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState(params.q ?? '');
  const [category, setCategory] = useState(params.kategorie ?? initialCategory);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT);
  const [filterOpen, setFilterOpen] = useState(false);
  const [mode, setMode] = useState<'product' | 'market'>('product');
  const targetCategory = params.kategorie ?? initialCategory;
  const paramKey = `${params.q ?? ''}|${targetCategory ?? ''}`;
  const [appliedKey, setAppliedKey] = useState(paramKey);
  if (appliedKey !== paramKey) {
    setAppliedKey(paramKey);
    if (params.q !== undefined || targetCategory !== undefined) setQuery(params.q ?? '');
    setCategory(targetCategory);
  }
  // Tastatur nur einmal je Aufruf vom Start-Suchfeld öffnen, nicht bei jeder Rückkehr (z. B. vom Produkt).
  const focusedToken = useRef<string | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    if (!params.focus || params.focus === focusedToken.current) return;
    focusedToken.current = params.focus;
    input.current?.focus();
    router.setParams({ focus: undefined });
  }, [params.focus]));
  const catalog = useCatalogSearch(query, category);
  // „Nur Basics“: statt einzelner Artikel die Produkttypen mit dem günstigsten Angebot je Kette.
  // Die Übersicht dient auch „Vergleichbar: … ab …“ bei Artikeln ohne Preis und wird deshalb immer geladen,
  // dazu je Typ die günstigste Beobachtung (Preis und Datum dieser Zeile).
  const { basics, lowestOffers } = useBasicSummaries();
  const basicMatches = filters.onlyBasics && basics ? searchBasics(basics, query, category) : [];
  const offersFor = useBasicOffers(basicMatches.map((basic) => basic.id), state.priceData.loadedAt);
  const basicItems = basicMatches.map((basic) => withBasicPrices(getProduct(basic.id) ?? basicTypeProduct({
    basicType: basic.id, basicName: basic.name, referenceAmount: basic.referenceAmount, referenceUnit: basic.referenceUnit,
  }), offersFor(basic.id)));
  // Ohne Basics-Daten (Demo, offline) bleiben die Standardprodukte mit Typ-ID aus dem lokalen Katalog.
  const found = !filters.onlyBasics ? catalog.items
    : basics?.length ? basicItems : catalog.items.filter((product) => isBasicTypeId(product.id));
  // Preise nur mit einer Filiale des Händlers im Umkreis (Netto je Händler), je Kette der günstigste.
  const items = useMemo(() => found.map((product) => scopedToNearby(product, state.nearby)), [found, state.nearby]);
  const loading = filters.onlyBasics ? basics === undefined || (basicItems.length > 0 && offersFor.loading) : catalog.loading;
  const storeIds = useMemo(() => filters.storeIds?.filter((id) => state.activeStoreIds.includes(id)) ?? state.activeStoreIds, [filters.storeIds, state.activeStoreIds]);
  // Artikel mit Preis zuerst (nach der gewählten Sortierung, „Empfohlen“ = Reihenfolge der Suche), danach
  // die ohne Preis in der Reihenfolge des Katalogs (alphabetisch). Alle Artikel mit Preis sind schon geladen
  // (use-catalog-search). Filter und Sortierung: lib/search-filters.ts, gleiche Regeln wie Web und iPhone.
  const hasPrice = useCallback((product: Product) => Boolean(cheapestPrice(product, storeIds)), [storeIds]);
  const results = useMemo(() => {
    const filtered = items
      .filter((p) => !filters.storeIds || p.prices.some((price) => storeIds.includes(price.storeId)))
      .filter((p) => !filters.onlyDeals || p.prices.some((price) => storeIds.includes(price.storeId) && isOfferPrice(price)))
      .filter((p) => !filters.onlyBio || isBioProduct(p));
    const priced = filtered.filter(hasPrice);
    return sortPricedFirst(filtered, hasPrice, searchComparator(priced, filters.sort, (product) => cheapestPrice(product, storeIds)));
  }, [items, filters, storeIds, hasPrice]);
  const groups = useMemo(() => groupByMarket(results, storeIds), [results, storeIds]);
  const rows: Row[] = mode === 'product'
    ? results.map((product) => ({ key: product.id, product, observation: cheapestPrice(product, storeIds) }))
    : groups.flatMap((group) => [{ key: group.storeId, group }, ...group.items.map((item) => ({ key: `${group.storeId}:${item.product.id}`, ...item }))]);

  // Chips: ausgewählt mit Akzent-Rahmen und -Schrift, damit die Wahl auch im Dunkelmodus klar ist.
  const button = (label: string, onPress: () => void, selected = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Inset.chipH, borderRadius: Radius.pill,
        borderWidth: 1.5, borderColor: selected ? Colors.primary : Colors.border,
        backgroundColor: selected ? Colors.primarySoft : pressed ? Colors.tile : Colors.card,
      })}>
      <AppText weight={selected ? 'extrabold' : 'semibold'} size={13} color={selected ? Colors.primary : Colors.text}>{label}</AppText>
    </Pressable>
  );
  const open = (product: Product) => {
    state.addRecentSearch(query);
    router.push({ pathname: '/produkt/[id]', params: { id: product.id } });
  };
  const resetSearch = () => { setQuery(''); setCategory(undefined); setFilters(DEFAULT); };
  return <>
    <FlatList data={rows} keyExtractor={(row) => row.key} keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: Colors.background }} contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: Spacing.four, gap: Spacing.three }}
      onEndReached={filters.onlyBasics ? undefined : catalog.loadMore} onEndReachedThreshold={0.5}
      ListHeaderComponent={<View style={{ gap: Spacing.three }}>
        {initialCategory ? null : <AppText weight="extrabold" size={28}>Suche</AppText>}
        <TextInput ref={input} value={query} onChangeText={setQuery} onSubmitEditing={() => state.addRecentSearch(query)}
          accessibilityLabel="Produkt oder Marke suchen" placeholder="Produkt oder Marke suchen" placeholderTextColor={Colors.textSecondary}
          returnKeyType="search" autoCorrect={false}
          style={{ backgroundColor: Colors.card, padding: 14, borderRadius: Radius.large, color: Colors.text, fontSize: 16 }} />
        <OfflineBanner />
        {!query ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {[...new Set([...state.recentSearches, 'Milch', 'Butter', 'Kaffee'])].map((term) => button(term, () => setQuery(term)))}
        </View> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two }}>
          {button('Alle', () => setCategory(undefined), !category)}
          {categories.map((c) => button(c.label, () => setCategory(c.id), category === c.id))}
        </ScrollView>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {button('Nach Produkt', () => setMode('product'), mode === 'product')}
          {button('Nach Markt', () => setMode('market'), mode === 'market')}
          {button('Nur Basics', () => setFilters({ ...filters, onlyBasics: !filters.onlyBasics }), filters.onlyBasics)}
          {button('Filter', () => setFilterOpen(true))}
          {button('Barcode scannen', () => router.push('/scanner'))}
        </View>
        {filters.onlyBasics ? <AppText size={12}>{`${results.length} Basics · alle Marken, günstigster Preis je Menge`}</AppText>
          : results.length ? <AppText size={12}>{resultCountText(results.length, results.filter(hasPrice).length, catalog.hasMore)}</AppText> : null}
        {loading ? <AppText>{filters.onlyBasics ? 'Basics werden geladen …' : 'Katalog wird geladen …'}</AppText> : null}
        {catalog.error && !filters.onlyBasics ? <AppText>Weitere Katalogdaten konnten gerade nicht geladen werden.</AppText> : null}
        {mode === 'market' ? <AppText size={12}>Nur Märkte mit Preisbeobachtung; Katalogprodukte ohne Preis findest du unter „Nach Produkt“.</AppText> : null}
        {state.priceData.kind === 'demo' || state.priceData.kind === 'offline' ? <DemoNotice /> : null}
      </View>}
      ListEmptyComponent={loading ? <ListState status="loading" /> : rows.length === 0 ? (
        <ListState
          status={catalog.error || state.priceData.kind === 'offline' || state.priceData.kind === 'cached' ? 'offline' : 'empty'}
          title={catalog.error ? 'Suche gerade nicht verfügbar' : 'Keine Treffer'}
          text={catalog.error ? 'Der Katalog ist nicht erreichbar. Du kannst es erneut versuchen.' : 'Versuche einen anderen Begriff oder passe die Filter an.'}
          loadedAt={state.priceData.loadedAt}
          onRetry={catalog.error ? state.reloadPrices : resetSearch}
          actionLabel={catalog.error ? 'Erneut versuchen' : 'Suche zurücksetzen'}
        />
      ) : undefined}
      ListFooterComponent={catalog.hasMore && !catalog.loading && !filters.onlyBasics ? button('Weitere Produkte laden', catalog.loadMore) : undefined}
      renderItem={({ item }) => {
        if (item.group) {
          const store = state.getStore(item.group.storeId);
          return <View style={{ gap: 5 }}>
            <StoreBadge storeId={store.id} />
            {/* Rechts nur das Datum der neuesten Beobachtung in diesem Markt. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText weight="bold" style={{ flex: 1 }}>{store.name} · {Number.isFinite(store.distanceKm) ? formatKm(store.distanceKm) : 'Entfernung unbekannt'}</AppText>
              <ObservedDate observation={{ observedAt: item.group.observedAt, demo: item.group.items.every(({ observation }) => observation.demo) }} />
            </View>
          </View>;
        }
        const product = item.product!;
        return <SearchResultRow product={product} observation={item.observation}
          comparable={comparableBasic(product.basicType, basics ?? [], lowestOffers)}
          onPress={() => open(product)} onAdd={() => state.addToCart(product.id)}
          onOpenComparable={(basicId) => router.push({ pathname: '/produkt/[id]', params: { id: basicId } })}
          onReport={isBasicTypeId(product.id) ? undefined : () => router.push({ pathname: '/preis-melden/[id]', params: { id: product.id } })} />;
      }} />
    <SearchFilterSheet visible={filterOpen} filters={filters} resultCount={results.length} onChange={setFilters} onReset={() => setFilters(DEFAULT)} onClose={() => setFilterOpen(false)} />
  </>;
}

// Basics-Übersicht einmal laden (undefined = lädt noch), danach alle Angebote in einer Abfrage für die
// günstigste Beobachtung je Typ. Ohne Angebote bleibt „Vergleichbar: … ab …“ weg (kein Preis ohne Datum).
function useBasicSummaries(): { basics: BasicSummary[] | undefined; lowestOffers: Record<string, LowestBasicOffer> } {
  const [basics, setBasics] = useState<BasicSummary[]>();
  const [lowestOffers, setLowestOffers] = useState<Record<string, LowestBasicOffer>>({});
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const items = await loadBasicSummaries(controller.signal);
      if (controller.signal.aborted) return;
      setBasics(items);
      const offers = items.length ? await loadAllBasicOffers(items.map((basic) => basic.id), controller.signal) : null;
      if (offers && !controller.signal.aborted) setLowestOffers(lowestBasicOffers(offers));
    })();
    return () => controller.abort();
  }, []);
  return { basics, lowestOffers };
}
