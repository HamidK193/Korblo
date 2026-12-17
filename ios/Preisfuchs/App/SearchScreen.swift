import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Suche nach UX v3 (docs/UX_V3_EINFACH.md „Suche“). Ohne Suchwort: Suchfeld mit Scanner, „Zuletzt gesucht“
/// (höchstens fünf, je mit Löschen-x) und sechs Kategorie-Kacheln mit „Alle Kategorien“, sonst freie Fläche.
/// Mit Suchwort: eine Chip-Zeile mit den Filtern direkt unter dem Suchfeld, darunter die Treffer als Liste,
/// je Gruppe zuerst sechs, dann „Mehr zeigen“.
struct SearchScreen: View {
    @Bindable var model: PriceListModel
    @State private var showsFilters = false
    @State private var showsScanner = false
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
                    SearchResults(model: model, pager: pager, query: current, showsFilters: $showsFilters)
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
        .sheet(isPresented: $showsScanner) { ProductScannerSheet(model: model) }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showsScanner = true } label: {
                    Image(systemName: "barcode.viewfinder")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(AppColors.ink)
                        .frame(minWidth: Metrics.touch, minHeight: Metrics.touch)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Barcode scannen")
                .accessibilityIdentifier("search.scanner")
            }
        }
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

/// Ohne Suchwort: „Zuletzt gesucht“ (höchstens fünf, je mit Löschen-x) und sechs Kategorie-Kacheln; „Alle
/// Kategorien“ klappt die übrigen auf. Sonst bleibt die Fläche frei (UX v3).
struct SearchStart: View {
    let model: PriceListModel
    @State private var showsAllCategories = false

    static let recentLimit = 5
    static let categoryLimit = 6

    private let columns = Array(repeating: GridItem(.flexible(), spacing: Metrics.Space.two, alignment: .top), count: 3)

    /// Kategorien wie auf Start (`HomeCategories.entries`, je Kennung einmal), „Sonstiges“ als letzte Kachel.
    nonisolated static func categoryNames(_ categories: [String]) -> [String] {
        let ordered = HomeCategories.entries(from: categories).map(\.name)
        let other = categories.first { CategoryStyle.id(for: $0) == "sonstiges" }
        return ordered + (other.map { [$0] } ?? [])
    }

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
        let history = Array(model.searchHistory.prefix(Self.recentLimit))
        return VStack(alignment: .leading, spacing: Metrics.Space.two) {
            SectionHeader(title: "Zuletzt gesucht")
            VStack(spacing: 0) {
                ForEach(Array(history.enumerated()), id: \.element) { index, entry in
                    recentRow(entry, index: index)
                    if index < history.count - 1 {
                        Divider().overlay(AppColors.border).padding(.leading, Metrics.Inset.row)
                    }
                }
            }
            .korbloSurface(radius: Metrics.Radius.large)
        }
    }

    private func recentRow(_ entry: String, index: Int) -> some View {
        HStack(spacing: 0) {
            Button {
                model.searchText = entry
            } label: {
                HStack(spacing: Metrics.Space.three) {
                    Image(systemName: "clock")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(AppColors.inkSecondary)
                        .accessibilityHidden(true)
                    Text(entry)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .padding(.leading, Metrics.Inset.row)
                .frame(minHeight: Metrics.touch)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Sucht erneut danach")
            .accessibilityIdentifier("search.recent.\(index)")
            Button {
                withAnimation(.snappy(duration: 0.2)) { model.removeSearch(entry) }
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(width: Metrics.touch, height: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("„\(entry)“ aus „Zuletzt gesucht“ entfernen")
            .accessibilityIdentifier("search.recent.remove.\(index)")
        }
    }

    private var categories: some View {
        let names = Self.categoryNames(model.categories)
        let shown = showsAllCategories ? names : Array(names.prefix(Self.categoryLimit))
        return VStack(alignment: .leading, spacing: Metrics.Space.three) {
            SectionHeader(title: "Kategorien")
            LazyVGrid(columns: columns, spacing: Metrics.Space.two) {
                ForEach(shown, id: \.self) { category in
                    NavigationLink {
                        CategoryScreen(model: model, category: category)
                    } label: {
                        VStack(spacing: 6) {
                            CategoryCircle(category: category, size: 44)
                            Text(category)
                                .korbloText(12, .semibold, relativeTo: .caption)
                                .foregroundStyle(AppColors.ink)
                                .multilineTextAlignment(.center)
                                .lineLimit(2)
                                .minimumScaleFactor(0.85)
                        }
                        .padding(.vertical, Metrics.Space.three)
                        .padding(.horizontal, Metrics.Space.one)
                        .frame(maxWidth: .infinity, minHeight: 104, alignment: .top)
                        .korbloSurface()
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Kategorie \(category)")
                    .accessibilityIdentifier("search.category.\(CategoryStyle.id(for: category))")
                }
            }
            if names.count > Self.categoryLimit {
                Button {
                    withAnimation(.snappy(duration: 0.25)) { showsAllCategories.toggle() }
                } label: {
                    Label(showsAllCategories ? "Weniger Kategorien" : "Alle Kategorien",
                          systemImage: showsAllCategories ? "chevron.up" : "chevron.down")
                        .korbloText(14, .heavy, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.accent)
                        .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("search.categories.all")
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

/// Ein Chip der Filterzeile: feste Schalter („Angebote“, „Bio“ …) stehen immer da, andere gesetzte Filter
/// (Kategorie, Sortierung, Märkte) nur, solange sie gelten. Tippen schaltet um bzw. entfernt.
private struct SearchFilterChip: Identifiable {
    let id: String
    let label: String
    let selected: Bool
    let toggle: () -> Void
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
    let model: PriceListModel
    let pager: CatalogPager
    let query: CatalogQuery
    @Binding var showsFilters: Bool
    /// Gruppen, deren Treffer über die ersten sechs hinaus offen sind; ein neues Suchwort klappt sie wieder zu.
    @State private var expanded: Set<String> = []

    /// Je Gruppe zuerst so viele Treffer, darunter „Mehr zeigen“ (UX v3).
    static let groupLimit = 6

    var body: some View {
        let found = listing
        let chips = filterChips
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            chipRow(chips)
            Text(found.countText)
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityLabel(found.countAccessibilityText)
                .accessibilityIdentifier("search.count")
            if found.basicsOnly {
                basicResults(found.basics)
            } else {
                articleResults(found)
            }
        }
        .onChange(of: query) { expanded = [] }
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

    /// Chips in fester Reihenfolge: Kategorie (wenn gewählt), die Schalter Angebote, Bio, Eigenmarke und Basics,
    /// dann gesetzte Sortierung, Märkte und „14 Tage“. Alles Weitere steht im Blatt „Filter“.
    private var filterChips: [SearchFilterChip] {
        let filters = model.filters
        var chips: [SearchFilterChip] = []
        if let category = model.catalogCategory {
            chips.append(SearchFilterChip(id: "category", label: category, selected: true) { model.clearCatalogCategory() })
        }
        chips.append(SearchFilterChip(id: "offersOnly", label: "Angebote", selected: filters.offersOnly) {
            model.filters.offersOnly.toggle()
        })
        chips.append(SearchFilterChip(id: "organicOnly", label: "Bio", selected: filters.organicOnly) {
            model.filters.organicOnly.toggle()
        })
        chips.append(SearchFilterChip(id: "privateLabelOnly", label: "Eigenmarke", selected: filters.privateLabelOnly) {
            model.filters.privateLabelOnly.toggle()
        })
        chips.append(SearchFilterChip(id: "basicsOnly", label: "Basics", selected: filters.basicsOnly) {
            model.filters.basicsOnly.toggle()
        })
        if filters.sort != .recommended {
            chips.append(SearchFilterChip(id: "sort", label: "Sortierung: \(filters.sort.rawValue)", selected: true) {
                model.filters.sort = .recommended
            })
        }
        if !filters.retailers.isEmpty {
            let names = Dictionary(model.retailerOptions.map { ($0.id, $0.name) }, uniquingKeysWith: { first, _ in first })
            for id in filters.retailers.sorted() {
                let name = names[id] ?? Chains.chain(id: id)?.name ?? id
                chips.append(SearchFilterChip(id: "market.\(id)", label: name, selected: true) {
                    _ = model.filters.retailers.remove(id)
                })
            }
        }
        if filters.recentOnly {
            chips.append(SearchFilterChip(id: "recentOnly", label: FilterSheet.recentTitle, selected: true) {
                model.filters.recentOnly = false
            })
        }
        return chips
    }

    // MARK: Ansicht

    /// Filterzeile direkt unter dem Suchfeld: „Filter“ öffnet das Blatt mit allen Möglichkeiten, die Chips
    /// schalten die häufigsten direkt um.
    private func chipRow(_ chips: [SearchFilterChip]) -> some View {
        let active = chips.filter(\.selected).count
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Metrics.Space.two) {
                Button {
                    showsFilters = true
                } label: {
                    ResultControlLabel(title: "Filter", systemImage: "slider.horizontal.3", count: active)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(active == 0 ? "Filter" : "Filter, \(active) gesetzt")
                .accessibilityIdentifier("search.filter")
                ForEach(chips) { chip in
                    KorbloChip(label: chip.label, systemImage: chip.selected ? "xmark" : nil, selected: chip.selected,
                               action: chip.toggle)
                        .accessibilityLabel(chip.selected ? "Filter \(chip.label) entfernen" : "Filter \(chip.label)")
                        .accessibilityIdentifier("search.filter.\(chip.id)")
                }
            }
            .padding(.horizontal, Metrics.page)
        }
        .padding(.horizontal, -Metrics.page)
    }

    /// „Mehr zeigen“ unter einer gekürzten Gruppe.
    private func moreButton(_ group: String, hidden: Int) -> some View {
        Button {
            withAnimation(.snappy(duration: 0.25)) { _ = expanded.insert(group) }
        } label: {
            Text("Mehr zeigen (\(hidden))")
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("search.more.\(group)")
    }

    @ViewBuilder
    private func articleResults(_ found: SearchListing) -> some View {
        if !found.products.isEmpty {
            let open = expanded.contains("products")
            let shown = open ? found.products : Array(found.products.prefix(Self.groupLimit))
            ProductResults(model: model, products: shown, layout: .list)
            if shown.count < found.products.count {
                moreButton("products", hidden: found.products.count - shown.count)
            }
        }
        if query.enabled {
            let open = expanded.contains("catalog")
            let articles = open ? found.articles : Array(found.articles.prefix(Self.groupLimit))
            let hits = open ? found.hits : Array(found.hits.prefix(max(0, Self.groupLimit - articles.count)))
            let hidden = found.articles.count + found.hits.count - articles.count - hits.count
            CatalogArticleList(model: model, pager: pager, query: query,
                               title: found.products.isEmpty ? nil : "Weitere Artikel",
                               articles: articles, hits: hits, showsLoadMore: hidden == 0,
                               autoOpen: scanTarget(found), onAutoOpen: { model.scannedCode = nil })
            if hidden > 0 {
                moreButton("catalog", hidden: hidden)
            }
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
            let shown = expanded.contains("basics") ? matches : Array(matches.prefix(Self.groupLimit))
            LazyVStack(spacing: Metrics.Space.three) {
                ForEach(shown) { match in
                    BasicResultCard(model: model, summary: match.summary, figures: match.figures)
                }
            }
            if shown.count < matches.count {
                moreButton("basics", hidden: matches.count - shown.count)
            }
        }
    }
}
