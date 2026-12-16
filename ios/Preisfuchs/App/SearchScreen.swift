import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Suche (docs/APP_ABGLEICH.md „Suche“). Ohne Suchwort: „Zuletzt gesucht“ und die Kategorien. Mit Suchwort:
/// eine Zeile mit Trefferzahl, „Filter“ und dem Umschalter Kacheln ↔ Zeilen, darunter gesetzte Filter als
/// entfernbare Chips, dann die Treffer mit Preis und weitere Artikel aus dem Katalog.
struct SearchScreen: View {
    @Bindable var model: PriceListModel
    @AppStorage(ResultLayout.storageKey) private var layout = ResultLayout.tiles
    @State private var showsFilters = false
    @State private var pager = CatalogPager()

    private var term: String {
        model.searchText.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Mit Suchwort oder gewählter Kategorie stehen Treffer da, sonst die Startansicht.
    private var showsResults: Bool { !term.isEmpty || model.catalogCategory != nil }

    /// Der Katalog lässt sich nur ohne Filter und Sortierung durchsuchen; er liefert nur Artikel mit Preis, nach
    /// einem Scan alle, damit ein Artikel ohne Preis seine Produktseite öffnen kann.
    private var query: CatalogQuery {
        CatalogQuery(term: term, category: model.catalogCategory,
                     enabled: showsResults && model.canBrowseCatalog && model.filters == CatalogFilters(),
                     onlyPriced: model.scannedCode != term)
    }

    var body: some View {
        let current = query
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                DataNotice(model: model)
                CatalogFeedback(model: model)
                if showsResults {
                    SearchResults(model: model, pager: pager, query: current, layout: $layout,
                                  showsFilters: $showsFilters)
                } else {
                    SearchStart(model: model)
                }
            }
            .padding(.horizontal, Metrics.page)
            .padding(.vertical, Metrics.Space.four)
        }
        .scrollDismissesKeyboard(.immediately)
        .korbloScreen()
        .navigationTitle(Wording.tabSearch)
        // Ohne diese Angabe wechselt die Leiste beim Wischen in die große Form: Der Titel verschwindet,
        // das Suchfeld rutscht nach unten (Durchgang 13.12., Bild „2-Suche-…-unten“).
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showsFilters) { FilterSheet(model: model) }
        .searchable(text: $model.searchText, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: "Lebensmittel suchen")
        .searchSuggestions {
            ForEach(model.searchSuggestions) { product in
                Button {
                    model.searchText = product.name
                    model.rememberSearch()
                    model.selectedProduct = product
                } label: {
                    HStack {
                        ProductImage(url: product.imageURL, category: product.category, size: 32)
                        Text(product.name)
                    }
                }
                .accessibilityIdentifier("search.suggestion.\(product.id)")
            }
        }
        .onSubmit(of: .search) { model.rememberSearch() }
        .task(id: current) { await pager.reload(current, model: model) }
        .refreshable {
            await model.reload()
            await pager.reload(query, model: model)
        }
    }
}

// MARK: - Startansicht

/// Ohne Suchwort: „Zuletzt gesucht“ als Liste und darunter die Kategorien als Raster.
private struct SearchStart: View {
    let model: PriceListModel

    private let columns = [GridItem(.adaptive(minimum: 96), spacing: Metrics.Space.three, alignment: .top)]

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.five) {
            if !model.searchHistory.isEmpty {
                recentSearches
            }
            if !model.categories.isEmpty {
                categories
            }
        }
    }

    private var recentSearches: some View {
        let history = model.searchHistory
        return VStack(alignment: .leading, spacing: Metrics.Space.two) {
            SectionHeader(title: "Zuletzt gesucht", action: "Löschen", actionLabel: "Zuletzt gesucht löschen",
                          onAction: { model.clearSearchHistory() })
            KorbloGroup {
                ForEach(Array(history.enumerated()), id: \.element) { index, entry in
                    Button {
                        model.searchText = entry
                    } label: {
                        KorbloRow(entry, systemImage: "clock", tint: AppColors.tintGray,
                                  divider: index < history.count - 1)
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Sucht erneut danach")
                    .accessibilityIdentifier("search.recent.\(index)")
                }
            }
        }
    }

    private var categories: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            SectionHeader(title: "Kategorien")
            LazyVGrid(columns: columns, spacing: Metrics.Space.four) {
                ForEach(model.categories, id: \.self) { category in
                    NavigationLink {
                        CategoryScreen(model: model, category: category)
                    } label: {
                        VStack(spacing: 6) {
                            CategoryCircle(category: category)
                            Text(category)
                                .korbloText(12, .semibold, relativeTo: .caption)
                                .foregroundStyle(AppColors.ink)
                                .multilineTextAlignment(.center)
                                .lineLimit(2)
                        }
                        .frame(maxWidth: .infinity, minHeight: Metrics.touch, alignment: .top)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Kategorie \(category)")
                    .accessibilityIdentifier("search.category.\(CategoryStyle.id(for: category))")
                }
            }
        }
    }
}

// MARK: - Treffer

private struct BasicMatch: Identifiable {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    var id: String { summary.id }
}

/// Ein gesetzter Filter als Chip unter der Trefferzeile; Tippen entfernt ihn.
private struct SearchFilterChip: Identifiable {
    let id: String
    let label: String
    let remove: () -> Void
}

/// Was die Suche gerade zeigt: Treffer mit Preis, weitere Katalogartikel und Server-Treffer oder die Basics.
private struct SearchListing {
    var products: [GroceryProduct] = []
    var basics: [BasicMatch] = []
    var articles: [CatalogArticle] = []
    var hits: [ArticleSearchHit] = []
    /// Der Katalog lädt noch; ein leeres Ergebnis ist dann noch nicht endgültig.
    var isBusy = false
    var hasMore = false
    var catalogFailed = false
    var basicsOnly = false

    var count: Int { basicsOnly ? basics.count : products.count + articles.count + hits.count }

    /// „33 Treffer“, mit weiteren Seiten im Katalog „40+ Treffer“, bei „Nur Basics“ „5 Basics“.
    var countText: String {
        if basicsOnly { return count == 1 ? "1 Basic" : "\(count) Basics" }
        return hasMore ? "\(count)+ Treffer" : "\(count) Treffer"
    }

    var countAccessibilityText: String {
        hasMore && !basicsOnly ? "Mehr als \(count) Treffer" : countText
    }
}

private struct SearchResults: View {
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    let model: PriceListModel
    let pager: CatalogPager
    let query: CatalogQuery
    @Binding var layout: ResultLayout
    @Binding var showsFilters: Bool

    var body: some View {
        let found = listing
        let chips = filterChips
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            bar(found, filterCount: chips.count)
            if !chips.isEmpty {
                chipRow(chips)
            }
            if found.basicsOnly {
                basicResults(found.basics)
            } else {
                articleResults(found)
            }
        }
    }

    // MARK: Daten

    private var listing: SearchListing {
        if model.filters.basicsOnly {
            // Basics ersetzen die Artikel („Nur Basics“).
            return SearchListing(basics: basicMatches, basicsOnly: true)
        }
        let products = model.filteredProducts
        guard query.enabled, pager.loadedQuery == query else {
            return SearchListing(products: products, isBusy: query.enabled)
        }
        let articles = CatalogArticle.rows(entries: pager.entries, products: model.products,
                                           excluding: Set(products.map(\.id)))
        let hits = pager.entries.isEmpty ? model.additionalSearchHits : []
        return SearchListing(products: products, articles: articles, hits: hits, isBusy: pager.isLoading,
                             hasMore: pager.hasMore, catalogFailed: pager.failed)
    }

    /// Nach einem Scan: Gibt es zum Barcode nur Artikel ohne Preis, öffnet sich der erste als Produktseite.
    private func scanTarget(_ found: SearchListing) -> CatalogEntry? {
        guard let code = model.scannedCode, code == query.term, pager.loadedQuery == query, !pager.isLoading,
              !pager.failed, found.count == 0 else { return nil }
        return CatalogArticle.scanTarget(entries: pager.entries, products: model.products)
    }

    /// „Nur Basics“: Produkttypen, deren Name zur Suche und zur gewählten Kategorie passt.
    /// Wie auf der Startseite: Preis, Marktzahl und Datum aus denselben Angeboten wie auf der Produktseite.
    private var basicMatches: [BasicMatch] {
        model.basicSummaries.compactMap { summary -> BasicMatch? in
            guard BasicProduct.matches(basicType: summary.basicType, basicName: summary.basicName,
                                       term: query.term, category: query.category),
                  let figures = model.basicCardFigures(summary) else { return nil }
            return BasicMatch(summary: summary, figures: figures)
        }
    }

    /// Gesetzte Filter in fester Reihenfolge: Kategorie, Sortierung, Märkte, Eigenschaften.
    private var filterChips: [SearchFilterChip] {
        let filters = model.filters
        var chips: [SearchFilterChip] = []
        if let category = model.catalogCategory {
            chips.append(SearchFilterChip(id: "category", label: category) { model.clearCatalogCategory() })
        }
        if filters.sort != .recommended {
            chips.append(SearchFilterChip(id: "sort", label: "Sortierung: \(filters.sort.rawValue)") {
                model.filters.sort = .recommended
            })
        }
        if !filters.retailers.isEmpty {
            let names = Dictionary(model.retailerOptions.map { ($0.id, $0.name) }, uniquingKeysWith: { first, _ in first })
            for id in filters.retailers.sorted() {
                let name = names[id] ?? Chains.chain(id: id)?.name ?? id
                chips.append(SearchFilterChip(id: "market.\(id)", label: name) {
                    _ = model.filters.retailers.remove(id)
                })
            }
        }
        if filters.offersOnly {
            chips.append(SearchFilterChip(id: "offersOnly", label: "Nur Angebote") { model.filters.offersOnly = false })
        }
        if filters.basicsOnly {
            chips.append(SearchFilterChip(id: "basicsOnly", label: "Nur Basics") { model.filters.basicsOnly = false })
        }
        if filters.organicOnly {
            chips.append(SearchFilterChip(id: "organicOnly", label: "Bio") { model.filters.organicOnly = false })
        }
        if filters.privateLabelOnly {
            chips.append(SearchFilterChip(id: "privateLabelOnly", label: "Eigenmarke") {
                model.filters.privateLabelOnly = false
            })
        }
        if filters.recentOnly {
            chips.append(SearchFilterChip(id: "recentOnly", label: FilterSheet.recentTitle) {
                model.filters.recentOnly = false
            })
        }
        return chips
    }

    // MARK: Ansicht

    private func bar(_ found: SearchListing, filterCount: Int) -> some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let controlLayout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(spacing: Metrics.Space.two))
        return controlLayout {
            Text(found.countText)
                .korbloText(.label)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityLabel(found.countAccessibilityText)
                .accessibilityIdentifier("search.count")
            if !stacked { Spacer(minLength: 0) }
            HStack(spacing: Metrics.Space.two) {
                Button {
                    showsFilters = true
                } label: {
                    ResultControlLabel(title: "Filter", systemImage: "slider.horizontal.3", count: filterCount)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(filterCount == 0 ? "Filter" : "Filter, \(filterCount) gesetzt")
                .accessibilityIdentifier("search.filter")
                ResultLayoutToggle(layout: $layout)
            }
        }
    }

    private func chipRow(_ chips: [SearchFilterChip]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Metrics.Space.two) {
                ForEach(chips) { chip in
                    KorbloChip(label: chip.label, systemImage: "xmark", action: chip.remove)
                        .accessibilityLabel("Filter \(chip.label) entfernen")
                        .accessibilityIdentifier("search.filter.\(chip.id)")
                }
            }
            .padding(.horizontal, Metrics.page)
        }
        .padding(.horizontal, -Metrics.page)
    }

    @ViewBuilder
    private func articleResults(_ found: SearchListing) -> some View {
        if !found.products.isEmpty {
            ProductResults(model: model, products: found.products, layout: layout)
        }
        if query.enabled {
            CatalogArticleList(model: model, pager: pager, query: query,
                               title: found.products.isEmpty ? nil : "Weitere Artikel",
                               articles: found.articles, hits: found.hits,
                               autoOpen: scanTarget(found), onAutoOpen: { model.scannedCode = nil })
        }
        if found.count == 0 && !found.isBusy && !found.catalogFailed && !model.isLoading {
            CatalogEmptyView(
                title: "Keine Treffer",
                message: "Versuche einen anderen Suchbegriff oder entferne die Filter.",
                symbol: "magnifyingglass",
                actionTitle: "Suche zurücksetzen"
            ) {
                model.searchText = ""
                model.filters = CatalogFilters()
                model.clearCatalogCategory()
            }
        }
    }

    @ViewBuilder
    private func basicResults(_ matches: [BasicMatch]) -> some View {
        if matches.isEmpty {
            KorbloEmptyState(model.basicSummaries.isEmpty ? "Basics gerade nicht verfügbar" : "Keine Basics gefunden",
                             text: "Basics fassen alle Marken eines Produkts zusammen. Entferne den Filter, um alle Artikel zu sehen.",
                             systemImage: "magnifyingglass")
        } else {
            LazyVStack(spacing: Metrics.Space.three) {
                ForEach(matches) { match in
                    BasicResultCard(model: model, summary: match.summary, figures: match.figures)
                }
            }
        }
    }
}
