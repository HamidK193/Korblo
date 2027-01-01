import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

import { categoryLabel, sortLabel } from '@/i18n/catalog-labels';
import { useLanguage } from '@/i18n/language';

import { CategoryIcon, categoryTint, isPlainCategory } from '@/components/category-icon';
import { FilterChip } from '@/components/filter-chip';
import { FilterSheet, type FilterProperty } from '@/components/filter-sheet';
import { ProductList, type ListGroup } from '@/components/product-list';
import { ResultBar } from '@/components/result-bar';
import { SecondaryButton } from '@/components/settings';
import { ListState, OfflineBanner } from '@/components/system-states';
import { AppText, AppTextInput, ContentTitle, Icon, Kicker, SupportingText } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, getProduct, type Product } from '@/data/products';
import { basicTypeProduct, useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import { isBasicTypeId, loadAllBasicOffers, loadBasicSummaries, searchBasics, type BasicSummary } from '@/lib/basics';
import { isCatalogBarcode, rankSearchHits } from '@/lib/catalog';
import { isLargeFont } from '@/lib/font-scale';
import { cheapestPrice } from '@/lib/pricing';
import { useResultLayout } from '@/lib/result-layout';
import {
  activeFilterChips, DEFAULT_SEARCH_FILTERS, effectiveSort, filterCount, MAX_AGE_DAYS, searchSorts, todayInGermany,
  withoutFilter, withoutFilters, type ActiveFilter, type FilterKey, type FilterLabels, type SearchFilters,
} from '@/lib/search-filters';
import { searchKindSuggestions } from '@/lib/search-kinds';
import { searchResults } from '@/lib/search-results';
import { comparableBasic, lowestBasicOffers, resultCountText, withPriceOnly, type LowestBasicOffer } from '@/lib/unpriced';
import { openStartGate } from '@/lib/start-gate';
import { useCatalogSearch } from '@/lib/use-catalog-search';
import { useAppState } from '@/state/app-state';

// UX v3 (docs/UX_V3_EINFACH.md „Suche“): höchstens fünf „Zuletzt gesucht“, sechs Kategorie-Kacheln, je Gruppe sechs Treffer.
const MAX_RECENT = 5;
const CATEGORY_TILES = 6;
const GROUP_LIMIT = 6;
export const NO_HITS_TEXT = 'Versuche einen allgemeinen Begriff wie „Milch“ oder „Nudeln“. Wenn du ein bestimmtes Produkt vor dir hast, kannst du seinen Barcode scannen.';
const SEARCH_LABELS: FilterLabels = { defaultSort: DEFAULT_SEARCH_FILTERS.sort };
type CatalogMode = 'automatic' | 'priced' | 'catalog';

// Bei großer Systemschrift passt „Produkt oder Marke suchen“ nicht ins Feld; die Lupe sagt schon „suchen“.
export function searchPlaceholder(fontScale: number) {
  return isLargeFont(fontScale) ? 'Produkt oder Marke' : 'Produkt oder Marke suchen';
}

// Tab „Suche“: Kopf fest (Titel und Suchfeld mit Scanner). Ohne Suchwort und Filter „Zuletzt gesucht“ und die
// Kategorien, ohne Katalog-Abruf; mit Suchwort oder Filter die Treffer (docs/APP_ABGLEICH.md, „Suche“).
export default function SearchScreen() {
  const { t } = useLanguage();
  const params = useLocalSearchParams<{ q?: string; focus?: string; nurBasics?: string }>();
  const { recentSearches, addRecentSearch, removeRecentSearch } = useAppState();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { fontScale } = useWindowDimensions();
  const [query, setQuery] = useState(params.q ?? '');
  const [catalogMode, setCatalogMode] = useState<CatalogMode>('automatic');
  const changeQuery = (text: string) => {
    setCatalogMode('automatic');
    setQuery(text);
  };
  const [filters, setFilters] = useState<SearchFilters>(() => ({ ...DEFAULT_SEARCH_FILTERS, onlyBasics: params.nurBasics === '1' }));
  // Neue Parameter übernehmen: `q` als Suchwort, `nurBasics=1` setzt „Nur Basics“ (Start › „Günstig in deiner Nähe“).
  const [applied, setApplied] = useState({ q: params.q, nurBasics: params.nurBasics });
  if (applied.q !== params.q || applied.nurBasics !== params.nurBasics) {
    setApplied({ q: params.q, nurBasics: params.nurBasics });
    if (params.q !== undefined && params.q !== applied.q) changeQuery(params.q);
    if (params.nurBasics === '1' && applied.nurBasics !== '1') setFilters((current) => ({ ...current, onlyBasics: true }));
  }
  // Den Parameter danach entfernen, damit „Alle“ auf Start ihn beim nächsten Mal wieder setzt.
  useEffect(() => {
    if (params.nurBasics) router.setParams({ nurBasics: undefined });
  }, [params.nurBasics]);
  // Tastatur nur einmal je Aufruf vom Start-Suchfeld öffnen, nicht bei jeder Rückkehr (z. B. vom Produkt).
  const focusedToken = useRef<string | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    openStartGate();
    if (!params.focus || params.focus === focusedToken.current) return;
    focusedToken.current = params.focus;
    input.current?.focus();
    router.setParams({ focus: undefined });
  }, [params.focus]));
  // Treffer mit dem zurückgestellten Suchwort rechnen: Tippen bleibt flüssig, auch bei vielen Treffern.
  const deferredQuery = useDeferredValue(query);
  const searching = query.trim().length > 0 || filterCount(filters, SEARCH_LABELS) > 0;
  const remember = () => addRecentSearch(query);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.two, gap: Spacing.three }}>
        <ContentTitle kind="screenTitle">{t('tabs.search')}</ContentTitle>
        <View style={{
          minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingLeft: Spacing.four, paddingRight: Spacing.one,
          borderRadius: Radius.pill, backgroundColor: Colors.card, boxShadow: `0 2px 0 ${Colors.fieldShadow}`,
        }}>
          <Icon name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={20} color={Colors.textSecondary} />
          <AppTextInput ref={input} value={query} onChangeText={changeQuery} onSubmitEditing={remember}
            accessibilityLabel={t('search.input')} placeholder={t(isLargeFont(fontScale) ? 'search.inputShort' : 'search.input')} placeholderTextColor={Colors.textSecondary}
            returnKeyType="search" autoCorrect={false}
            style={{ flex: 1, minHeight: TOUCH, paddingVertical: 0, paddingHorizontal: Spacing.two, color: Colors.text, fontSize: 16 }} />
          {query ? (
            <Pressable onPress={() => changeQuery('')} accessibilityRole="button" accessibilityLabel={t('search.clear')}
              style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }} size={20} color={Colors.textSecondary} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push('/scanner')} accessibilityRole="button" accessibilityLabel={t('search.scan')}
            style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={22} />
          </Pressable>
        </View>
      </View>
      {searching ? (
        <CatalogResults query={deferredQuery} remote={deferredQuery.trim().length > 0} filters={filters} onFiltersChange={setFilters}
          defaults={DEFAULT_SEARCH_FILTERS} withCategory grouped onOpen={remember}
          onPickSuggestion={query === deferredQuery ? changeQuery : undefined}
          catalogMode={query === deferredQuery ? catalogMode : 'priced'}
          onChooseCatalogMode={query === deferredQuery ? setCatalogMode : undefined} />
      ) : (
        <SearchStart recent={recentSearches.slice(0, MAX_RECENT)} onPick={changeQuery} onRemove={removeRecentSearch} />
      )}
    </View>
  );
}

// Ohne Suchwort: „Zuletzt gesucht“ als Liste und sechs Kategorie-Kacheln, „Alle Kategorien“ klappt die übrigen auf.
// Sonst bleibt die Fläche frei; nichts wird geladen.
function SearchStart({ recent, onPick, onRemove }: { recent: string[]; onPick: (term: string) => void; onRemove: (term: string) => void }) {
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const [allCategories, setAllCategories] = useState(false);
  const tile = Math.floor((Math.min(width, 700) - PAGE * 2 - Spacing.two) / 2);
  const shown = allCategories ? categories : categories.slice(0, CATEGORY_TILES);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.two, paddingBottom: Spacing.six, gap: Spacing.five }}>
      {recent.length ? (
        <View style={{ gap: Spacing.two }}>
          <Kicker>{t('search.recent')}</Kicker>
          <View style={{ borderRadius: Radius.large, backgroundColor: Colors.card, overflow: 'hidden' }}>
            {recent.map((term, index) => (
              <View key={term} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: index ? 1 : 0, borderTopColor: Colors.border }}>
                <Pressable onPress={() => onPick(term)} accessibilityRole="button" accessibilityLabel={t('search.term', { term })}
                  style={({ pressed }) => ({
                    flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingLeft: Spacing.four,
                    backgroundColor: pressed ? Colors.tile : 'transparent',
                  })}>
                  <Icon name={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }} size={18} color={Colors.textSecondary} />
                  <AppText size={15} numberOfLines={1} style={{ flex: 1 }}>{term}</AppText>
                </Pressable>
                <Pressable onPress={() => onRemove(term)} accessibilityRole="button" accessibilityLabel={t('search.remove', { term })}
                  style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={Colors.textSecondary} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ gap: Spacing.two }}>
        <Kicker>{t('search.categories')}</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {shown.map((category) => (
            <Pressable key={category.id} onPress={() => router.push({ pathname: '/kategorie/[id]', params: { id: category.id } })}
              accessibilityRole="button" accessibilityLabel={categoryLabel(category.id, category.label, language)}
              style={({ pressed }) => ({
                width: tile, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two,
                borderRadius: Radius.row, backgroundColor: pressed ? Colors.tile : Colors.card,
              })}>
              <View style={{
                width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryTint(category.id),
                borderWidth: isPlainCategory(category.id) ? 1 : 0, borderColor: Colors.border,
              }}>
                <CategoryIcon id={category.id} size={22} />
              </View>
              {/* Bis zu drei Zeilen: „Milch, Molkerei & Eier“ braucht bei großer Schrift mehr als zwei. */}
              <AppText weight="semibold" size={13} numberOfLines={3} style={{ flex: 1 }}>{categoryLabel(category.id, category.label, language)}</AppText>
            </Pressable>
          ))}
        </View>
        {categories.length > CATEGORY_TILES ? (
          <Pressable onPress={() => setAllCategories((open) => !open)} accessibilityRole="button" accessibilityState={{ expanded: allCategories }}
            style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
            <AppText weight="extrabold" size={14} color={Colors.primary}>{allCategories ? t('search.fewer') : t('search.all')}</AppText>
            <Icon name={allCategories ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
              size={18} color={Colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

type CatalogResultsProps = {
  query: string;
  // Fester Gang der Kategorie-Seite; sonst der Gang aus dem Filter.
  categoryId?: string;
  // Katalog-Abfrage beim Server erlaubt (Suche nur mit Suchwort).
  remote: boolean;
  filters: SearchFilters;
  onFiltersChange: (filters: SearchFilters) => void;
  // Standard der Seite für „×“, „Alle löschen“ und „Zurücksetzen“ (Suche „Empfohlen“, Kategorie „Preis“).
  defaults: SearchFilters;
  // Abschnitt „Kategorie“ im Blatt (nur Suche).
  withCategory?: boolean;
  // Suche nach UX v3: Chip-Zeile statt Kopfzeile, Treffer als Liste, je Gruppe sechs mit „Mehr zeigen“.
  grouped?: boolean;
  onOpen?: (product: Product) => void;
  onPickSuggestion?: (query: string) => void;
  catalogMode?: CatalogMode;
  onChooseCatalogMode?: (mode: Exclude<CatalogMode, 'automatic'>) => void;
};

// Schalter, die in der Chip-Zeile der Suche immer stehen (gleiche Reihenfolge wie auf dem iPhone).
const TOGGLES: { key: FilterKey & ('onlyDeals' | 'onlyBio' | 'onlyPrivateLabel' | 'onlyBasics'); label: 'tabs.offers' | 'search.basics' | 'filter.organic' | 'filter.ownBrand' }[] = [
  { key: 'onlyDeals', label: 'tabs.offers' },
  { key: 'onlyBio', label: 'filter.organic' },
  { key: 'onlyPrivateLabel', label: 'filter.ownBrand' },
  { key: 'onlyBasics', label: 'search.basics' },
];
const FILTER_ICON = { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' } as const;

// Chip-Zeile direkt unter dem Suchfeld: „Filter (n)“ öffnet das Blatt mit allen Möglichkeiten, die Schalter wirken
// sofort; andere gesetzte Filter (Kategorie, Sortierung, Märkte, Alter) stehen dahinter mit „×“.
function SearchFilterRow({ filters, chips, onToggle, onRemove, onOpenFilter }: {
  filters: SearchFilters; chips: readonly ActiveFilter[]; onToggle: (key: FilterKey, value: boolean) => void;
  onRemove: (key: FilterKey) => void; onOpenFilter: () => void;
}) {
  const { t } = useLanguage();
  const others = chips.filter((chip) => !TOGGLES.some((toggle) => toggle.key === chip.key));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -PAGE }} contentContainerStyle={{ gap: Spacing.two, alignItems: 'center', paddingHorizontal: PAGE }}>
      <FilterChip label={t('filter.title')} icon={FILTER_ICON} count={chips.length} selected={chips.length > 0} onPress={onOpenFilter}
        accessibilityLabel={chips.length ? t('filter.active', { count: chips.length }) : t('filter.title')} />
      {TOGGLES.map((toggle) => (filters[toggle.key]
        ? <FilterChip key={toggle.key} label={t(toggle.label)} removable onPress={() => onToggle(toggle.key, false)} />
        : <FilterChip key={toggle.key} label={t(toggle.label)} onPress={() => onToggle(toggle.key, true)} />))}
      {others.map((chip) => <FilterChip key={chip.key} label={chip.label} removable onPress={() => onRemove(chip.key)} />)}
    </ScrollView>
  );
}

// Treffer der Suche und der Kategorie-Seite: Zeile mit Anzahl, „Filter (n)“ und Umschalter, darunter die
// gesetzten Filter als Chips und die virtualisierte Liste. Filter und Sortierung: lib/search-results.ts,
// gleiche Regeln wie Web und iPhone.
export function CatalogResults({
  query, categoryId, remote, filters, onFiltersChange, defaults, withCategory = false, grouped = false,
  onOpen, onPickSuggestion, catalogMode = 'priced', onChooseCatalogMode,
}: CatalogResultsProps) {
  const { t, language } = useLanguage();
  const state = useAppState();
  const [savedLayout, setLayout] = useResultLayout();
  const layout = grouped ? 'list' : savedLayout;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [listRevision, setListRevision] = useState(0);
  // Aufgeklappte Gruppen; ein neues Suchwort klappt sie wieder zu.
  const [expanded, setExpanded] = useState<{ query: string; groups: readonly ListGroup[] }>({ query, groups: [] });
  const openGroups = new Set(expanded.query === query ? expanded.groups : []);
  const category = categoryId ?? filters.categoryId;
  const canBrowseFullCatalog = Boolean(onChooseCatalogMode) && remote && !filters.onlyBasics
    && !filters.onlyDeals && !filters.onlyRecent && !filters.storeIds?.length;
  const catalog = useCatalogSearch(query, category, {
    enabled: remote && !filters.onlyBasics,
    pricedOnly: !(canBrowseFullCatalog && catalogMode === 'catalog'),
    preferServerOrder: grouped,
    fallbackToUnpriced: canBrowseFullCatalog && catalogMode === 'automatic' && !isCatalogBarcode(query),
  });
  const includesUnpriced = catalog.includesUnpriced;
  // „Nur Basics“: statt einzelner Artikel die Produkttypen mit dem günstigsten Angebot je Kette. Die Übersicht
  // dient auch „Vergleichbar: … ab …“ bei Artikeln ohne Preis.
  const { basics, lowestOffers } = useBasicSummaries();
  const basicMatches = filters.onlyBasics && basics ? searchBasics(basics, query, category) : [];
  const offersFor = useBasicOffers(basicMatches.map((basic) => basic.id), state.priceData.loadedAt);
  const basicItems = basicMatches.map((basic) => withBasicPrices(getProduct(basic.id) ?? basicTypeProduct({
    basicType: basic.id, basicName: basic.name, referenceAmount: basic.referenceAmount, referenceUnit: basic.referenceUnit,
  }), offersFor(basic.id)));
  // Ohne Basics-Daten (Demo, offline) bleiben die Standardprodukte mit Typ-ID aus dem lokalen Katalog.
  const matches = !filters.onlyBasics ? catalog.items
    : basics?.length ? basicItems : catalog.items.filter((product) => isBasicTypeId(product.id));
  const orderedMatches = catalog.usesServerOrder ? matches : rankSearchHits(matches, query);
  const found = includesUnpriced ? orderedMatches : withPriceOnly(orderedMatches);
  const loading = filters.onlyBasics ? basics === undefined || (basicItems.length > 0 && offersFor.loading) : catalog.loading;

  // Gewählte Märkte, nur aktive; bleibt keiner übrig, gelten alle aktiven.
  const picked = filters.storeIds?.filter((id) => state.activeStoreIds.includes(id));
  const storeIds = picked?.length ? picked : state.activeStoreIds;
  // „Entfernung“ nur mit Standort und geladenen Filialen; sonst gilt der Standard der Seite.
  const branches = state.storesFromOsm ? state.branches : [];
  const sortOptions = searchSorts(branches.length > 0).filter((option) => option.key !== 'empfohlen' || defaults.sort === 'empfohlen');
  const wanted = effectiveSort(filters.sort, branches.length > 0);
  const sort = sortOptions.some((option) => option.key === wanted) ? wanted : defaults.sort;
  const effective: SearchFilters = { ...filters, sort, storeIds: picked?.length ? picked : undefined };
  const results = searchResults(found, effective, { storeIds, nearby: state.nearby, branches, today: todayInGermany() });
  const hasPrice = (product: Product) => Boolean(cheapestPrice(product, storeIds));
  const priced = results.filter(hasPrice).map((product) => ({ product }));
  const elsewhere = results.filter((product) => !hasPrice(product)).map((product) => ({ product }));

  const firstGroup = priced.length ? priced : elsewhere;
  const suggestions = onPickSuggestion && catalog.usesServerOrder && !catalog.error
    ? searchKindSuggestions(query, firstGroup.slice(0, GROUP_LIMIT).map(({ product }) => product))
    : [];
  const afterPreview = onPickSuggestion && suggestions.length ? (
    <View style={{ gap: Spacing.one }}>
      <SupportingText weight="semibold">{t('search.suggestions')}</SupportingText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        {suggestions.map((suggestion) => (
          <FilterChip key={suggestion.query} label={suggestion.label} accessibilityLabel={t('search.term', { term: suggestion.label })}
            onPress={() => {
              onPickSuggestion(suggestion.query);
              setListRevision((revision) => revision + 1);
            }} />
        ))}
      </View>
    </View>
  ) : undefined;

  const labels: FilterLabels = { defaultSort: defaults.sort };
  const chips = activeFilterChips(effective, labels);
  const more = catalog.hasMore && !filters.onlyBasics;
  const waitingForPrices = state.priceData.kind === 'demo' && state.priceData.reloading && !state.priceData.loadedAt;
  const emptyPending = !results.length && (loading || waitingForPrices || catalog.error);
  const countText = emptyPending ? undefined
    : language === 'de' ? resultCountText(results.length, more)
      : t(more ? 'search.resultsMore' : results.length === 1 ? 'search.resultOne' : 'search.results',
          { count: results.length.toLocaleString(language) });
  const set = (patch: Partial<SearchFilters>) => onFiltersChange({ ...filters, ...patch });
  const openGroup = (group: ListGroup) => {
    setExpanded({ query, groups: [...openGroups, group] });
    if (more) catalog.loadMore();
  };
  const clearAll = () => onFiltersChange(withoutFilters(filters, defaults, labels));
  const properties: FilterProperty[] = [
    { key: 'onlyDeals', label: t('filter.deals'), hint: t('filter.dealHelp'), value: filters.onlyDeals, onChange: (value) => set({ onlyDeals: value }) },
    { key: 'onlyBasics', label: t('filter.basics'), hint: t('filter.basicHelp'), value: filters.onlyBasics, onChange: (value) => set({ onlyBasics: value }) },
    { key: 'onlyBio', label: t('filter.organic'), hint: t('filter.organicHelp'), value: filters.onlyBio, onChange: (value) => set({ onlyBio: value }) },
    { key: 'onlyPrivateLabel', label: t('filter.ownBrand'), hint: t('filter.brandHelp'), value: filters.onlyPrivateLabel, onChange: (value) => set({ onlyPrivateLabel: value }) },
    { key: 'onlyRecent', label: t('filter.recent', { count: MAX_AGE_DAYS }), hint: t('filter.freshHelp'), value: filters.onlyRecent, onChange: (value) => set({ onlyRecent: value }) },
  ];

  // Ohne Treffer der große Zustand; mit Treffern scheitert höchstens „Weitere laden“ (kleine Zeile am Ende).
  const browseFullCatalog = canBrowseFullCatalog && catalog.server && !includesUnpriced;
  const empty = loading ? <ListState status="loading" />
    : waitingForPrices ? null
    : catalog.error && !filters.onlyBasics ? (
      <ListState status="offline" title={t('search.unavailable')} text={t('search.catalogUnavailable')}
        loadedAt={state.priceData.loadedAt} onRetry={catalog.retry} actionLabel={t('common.retry')} />
    ) : more ? (
      <SecondaryButton label={t('search.more')} onPress={catalog.loadMore} />
    ) : (
      <ListState status="empty" title={t(browseFullCatalog ? 'search.noPricedHits' : 'search.noHits')}
        text={chips.length ? t('search.changeFilters') : t('search.noHitsHelp')}
        onRetry={chips.length ? clearAll : undefined} actionLabel={t('search.resetFilters')}>
        {browseFullCatalog && onChooseCatalogMode ? (
          <SecondaryButton label={t('search.openCatalog')} onPress={() => onChooseCatalogMode('catalog')} />
        ) : null}
      </ListState>
    );
  const footer = !results.length || filters.onlyBasics ? null
    : catalog.error ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' }}>
        <SupportingText style={{ flexShrink: 1 }}>{t('search.moreError')}</SupportingText>
        <Pressable onPress={catalog.retry} accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <SupportingText weight="bold" color={Colors.primary}>{t('common.retry')}</SupportingText>
        </Pressable>
      </View>
    ) : catalog.loading ? <ActivityIndicator color={Colors.primary} accessibilityLabel={t('search.moreLoading')} /> : null;

  const remove = (key: FilterKey) => onFiltersChange(withoutFilter(filters, key, defaults));
  // Gruppiert lädt der Server erst nach, wenn eine Gruppe aufgeklappt ist.
  const loadMore = more && (!grouped || openGroups.size > 0) ? catalog.loadMore : undefined;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: PAGE, paddingBottom: Spacing.one, gap: grouped ? Spacing.two : 0 }}>
        {grouped ? (
          <>
            <SearchFilterRow filters={filters} chips={chips} onToggle={(key, value) => set({ [key]: value })} onRemove={remove}
              onOpenFilter={() => setSheetOpen(true)} />
            {canBrowseFullCatalog && catalog.server && onChooseCatalogMode && (includesUnpriced || results.length > 0) ? (
              <SecondaryButton label={t(includesUnpriced ? 'search.pricedOnly' : 'search.openCatalog')}
                onPress={() => onChooseCatalogMode(includesUnpriced ? 'priced' : 'catalog')} />
            ) : null}
            {countText ? <SupportingText weight="semibold" accessibilityLiveRegion="polite">{countText}</SupportingText> : null}
          </>
        ) : (
          <ResultBar count={countText} filterCount={chips.length} onOpenFilter={() => setSheetOpen(true)} layout={layout} onLayoutChange={setLayout}
            chips={chips} onRemove={remove} onClearAll={clearAll} />
        )}
      </View>
      <ProductList key={listRevision} items={priced} unpriced={elsewhere} layout={layout} header={<OfflineBanner />} footer={footer} empty={empty}
        onEndReached={loadMore} storeIds={storeIds} onOpen={onOpen}
        showSearchKind={catalog.usesServerOrder && !isCatalogBarcode(query)}
        comparableFor={(product) => comparableBasic(product.basicType, basics ?? [], lowestOffers)}
        groups={grouped ? { limit: GROUP_LIMIT, open: openGroups, more, onMore: openGroup, afterPreview } : undefined} />
      <FilterSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} resultLabel={countText} canReset={chips.length > 0} onReset={clearAll}
        markets={{ value: effective.storeIds, onChange: (ids) => set({ storeIds: ids }) }}
        sort={{ options: sortOptions.map((option) => ({
          ...option,
          label: sortLabel(option.key, option.label, t) ?? option.label,
          hint: option.key === 'grundpreis' ? t('filter.searchUnitHint') : option.hint,
        })), value: sort, onChange: (key) => set({ sort: key }) }}
        category={withCategory ? {
          options: categories.map((item) => ({ id: item.id, label: categoryLabel(item.id, item.label, language) })),
          value: filters.categoryId,
          onChange: (id) => set({ categoryId: id }),
        } : undefined}
        properties={properties} />
    </View>
  );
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
