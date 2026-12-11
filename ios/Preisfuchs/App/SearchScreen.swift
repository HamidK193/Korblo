import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct SearchScreen: View {
    @Bindable var model: PriceListModel
    @State private var showsFilters = false
    @State private var selectedEntry: CatalogSelection?
    @State private var entries: [CatalogEntry] = []
    @State private var nextPage: CatalogCursor?
    @State private var loadedQuery: CatalogQuery?
    @State private var generation = UUID()
    @State private var loadingPage = false
    @State private var catalogError = false
    @State private var loadingBasic: String?
    @State private var basicLoadFailed = false

    private struct CatalogQuery: Equatable {
        let term: String
        let category: String?
        let enabled: Bool
    }

    private struct CatalogRow: Identifiable {
        let entry: CatalogEntry
        let product: GroceryProduct
        var id: UUID { entry.id }
    }

    private var query: CatalogQuery {
        CatalogQuery(
            term: model.searchText.trimmingCharacters(in: .whitespacesAndNewlines),
            category: model.catalogCategory,
            enabled: model.canBrowseCatalog && model.filters == CatalogFilters()
        )
    }

    private var showsObservedPrices: Bool {
        !query.enabled || !query.term.isEmpty
            || (loadedQuery == query && (catalogError || (!loadingPage && entries.isEmpty)))
    }

    private var groups: [(category: String, products: [GroceryProduct])] {
        Dictionary(grouping: model.filteredProducts, by: \.category)
            .sorted { $0.key.localizedStandardCompare($1.key) == .orderedAscending }
            .map { (category: $0.key, products: $0.value) }
    }

    /// „Nur Basics“: Produkttypen, deren Name zur Suche und zur gewählten Kategorie passt.
    /// Wie auf der Startseite: Preis, Marktzahl und Datum aus denselben Angeboten wie im Produkt-Blatt.
    private var basicMatches: [BasicMatch] {
        model.basicSummaries.compactMap { summary in
            guard BasicProduct.matches(basicType: summary.basicType, basicName: summary.basicName,
                                       term: query.term, category: query.category),
                  let figures = model.basicCardFigures(summary) else { return nil }
            return BasicMatch(summary: summary, figures: figures)
        }
    }

    /// Je geladener Menge erst die Artikel mit Preis, dann die ohne (in der Reihenfolge des Servers).
    /// Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) zeigen sich als eine Zeile.
    private var catalogProducts: [CatalogRow] {
        let observed = Dictionary(model.products.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let shown = showsObservedPrices ? Set(model.filteredProducts.map(\.id)) : []
        let rows: [CatalogRow] = entries.compactMap { entry in
            let id = entry.id.uuidString
            guard !shown.contains(id) else { return nil }
            return CatalogRow(entry: entry, product: entry.product(prices: observed[id]?.prices ?? []))
        }
        let hasPrice: (CatalogRow) -> Bool = { !$0.product.prices.isEmpty || $0.entry.hasPrice == true }
        let merged = ProductFamilies.mergeDuplicates(rows) { $0.entry.familyInfo(hasPrice: hasPrice($0)) }
        return UnpricedCatalog.pricedFirst(merged, hasPrice: hasPrice)
    }

    var body: some View {
        List {
            CatalogFeedback(model: model)
                .listRowBackground(Color.clear)
            Toggle(isOn: $model.filters.basicsOnly) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Nur Basics")
                    Text("Alle Marken zusammen, günstigster Preis je Menge")
                        .font(.caption).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .accessibilityIdentifier("search.basicsOnly")
            .listRowBackground(AppColors.card)
            if let category = model.catalogCategory {
                Button(action: model.clearCatalogCategory) {
                    Label(category, systemImage: "xmark.circle")
                }
                .accessibilityLabel("Kategorie \(category) entfernen")
                .listRowBackground(AppColors.card)
            }
            if query.term.isEmpty && query.category == nil && !model.searchHistory.isEmpty {
                KorbloSection("Zuletzt gesucht") {
                    ForEach(model.searchHistory, id: \.self) { query in
                        Button { model.searchText = query } label: {
                            Label(query, systemImage: "clock")
                        }
                    }
                    Button("Verlauf löschen") { model.clearSearchHistory() }
                }
                .listRowBackground(AppColors.card)
            }
            if model.filters.basicsOnly {
                // Basics ersetzen die Artikelliste („Nur Basics“).
                basicResults
            } else {
                if showsObservedPrices {
                    observedResults
                }
                if query.enabled {
                    catalogResults
                } else if model.filteredProducts.isEmpty && !model.isLoading {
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
                    .listRowBackground(Color.clear)
                }
            }
        }
        .listStyle(.plain)
        .korbloScreen()
        .navigationTitle("Produkte suchen")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showsFilters = true } label: {
                    Label("Filter", systemImage: "line.3.horizontal.decrease.circle")
                }
            }
        }
        .sheet(isPresented: $showsFilters) { FilterSheet(model: model) }
        .alert("Produkt nicht geladen", isPresented: $basicLoadFailed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Das Produkt konnte gerade nicht geladen werden. Bitte versuche es erneut.")
        }
        .sheet(item: $selectedEntry) { selection in
            CatalogProductDetail(model: model, selection: selection)
        }
        .searchable(text: $model.searchText, placement: .navigationBarDrawer(displayMode: .always), prompt: "Lebensmittel suchen")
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
        .task(id: query) { [requestedQuery = query] in await reloadCatalog(requestedQuery) }
        .refreshable {
            await model.reload()
            await reloadCatalog(query)
        }
    }

    @ViewBuilder
    private var observedResults: some View {
        if model.filters.sort != .recommended {
            ForEach(model.filteredProducts) { ProductListRow(model: model, product: $0) }
        } else {
            ForEach(groups, id: \.category) { group in
                KorbloSection(group.category) {
                    ForEach(group.products) { product in
                        ProductListRow(model: model, product: product)
                    }
                }
            }
        }
    }

    private var basicResults: some View {
        KorbloSection("Basics") {
            ForEach(basicMatches) { match in
                BasicSearchRow(summary: match.summary, figures: match.figures,
                               isLoading: loadingBasic == match.summary.basicType) { openBasic(match.summary) }
            }
            if basicMatches.isEmpty {
                Text(model.basicSummaries.isEmpty ? "Basics sind gerade nicht verfügbar." : "Keine Basics gefunden")
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .listRowBackground(AppColors.card)
    }

    /// Öffnet einen Typ wie die Basics der Startseite: Produkt mit dem günstigsten Angebot je Kette.
    @MainActor
    private func openBasic(_ summary: BasicSummary) {
        guard loadingBasic == nil else { return }
        loadingBasic = summary.basicType
        Task {
            do {
                model.selectedProduct = try await model.loadBasicProduct(summary)
            } catch is CancellationError {
                // Abgebrochen: nichts anzeigen.
            } catch {
                basicLoadFailed = true
            }
            loadingBasic = nil
        }
    }

    private var catalogResults: some View {
        KorbloSection(query.category ?? "Alle Artikel") {
            if loadedQuery == query {
                ForEach(catalogProducts) { row in
                    CatalogArticleRow(model: model, entry: row.entry, product: row.product,
                                      isLoadingBasic: loadingBasic != nil, openBasic: { openBasic($0) }) {
                        selectedEntry = .article(row.entry)
                    }
                    .accessibilityIdentifier("search.article.\(row.entry.id.uuidString)")
                }
                if entries.isEmpty {
                    ForEach(model.additionalSearchHits) { hit in
                        Button { selectedEntry = .searchHit(hit) } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(hit.name).font(.subheadline.weight(.semibold))
                                Text(hit.offerCount > 0 ? "Preisbeobachtungen im Detail" : "Katalogartikel")
                                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("search.article.\(hit.id.uuidString)")
                    }
                }
                if loadingPage {
                    ProgressView("Artikel werden geladen …")
                } else if catalogError {
                    Button("Katalog erneut laden") {
                        Task { await loadPage(query, token: generation) }
                    }
                } else if nextPage != nil {
                    Button("Mehr Artikel anzeigen") {
                        Task { await loadPage(query, token: generation) }
                    }
                } else if entries.isEmpty && model.filteredProducts.isEmpty && model.additionalSearchHits.isEmpty {
                    Text("Keine Artikel gefunden").foregroundStyle(AppColors.inkSecondary)
                }
            } else {
                ProgressView("Artikel werden geladen …")
            }
        }
        .listRowBackground(AppColors.card)
    }

    @MainActor
    private func reloadCatalog(_ requestedQuery: CatalogQuery) async {
        guard !Task.isCancelled, requestedQuery == query else { return }
        let token = UUID()
        generation = token
        loadedQuery = requestedQuery
        entries = []
        nextPage = nil
        catalogError = false
        loadingPage = requestedQuery.enabled
        guard requestedQuery.enabled else { return }
        if !requestedQuery.term.isEmpty {
            do {
                try await Task.sleep(for: .milliseconds(220))
            } catch {
                if token == generation { loadingPage = false }
                return
            }
        }
        guard token == generation else { return }
        loadingPage = false
        await loadPage(requestedQuery, token: token)
    }

    @MainActor
    private func loadPage(_ requestedQuery: CatalogQuery, token: UUID) async {
        guard token == generation, requestedQuery == query, !loadingPage else { return }
        loadingPage = true
        catalogError = false
        defer { if token == generation { loadingPage = false } }
        do {
            let page = try await model.browseCatalog(
                term: requestedQuery.term, category: requestedQuery.category, after: nextPage
            )
            try Task.checkCancellation()
            guard token == generation, requestedQuery == query else { return }
            var known = Set(entries.map(\.id))
            entries += page.entries.filter { known.insert($0.id).inserted }
            nextPage = page.next
        } catch {
            if token == generation && !Task.isCancelled { catalogError = true }
        }
    }
}

private struct BasicMatch: Identifiable {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    var id: String { summary.id }
}

/// Produkttyp in der Suche bei „Nur Basics“: Bild, Name, günstigster Vergleichspreis und Datum.
private struct BasicSearchRow: View {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    let isLoading: Bool
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(spacing: 12) {
                ProductImage(url: BasicProduct.imageURL(for: summary.basicType),
                             category: BasicProduct.category(for: summary.basicType), size: 48)
                VStack(alignment: .leading, spacing: 3) {
                    Text(summary.basicName).font(.subheadline.weight(.semibold))
                    Text("ab \(PriceFormatting.euro(figures.price)) \(summary.referenceLabel)")
                        .font(.subheadline.weight(.semibold)).monospacedDigit()
                    HStack {
                        Text(figures.marketCount == 1 ? "1 Markt" : "\(figures.marketCount) Märkte")
                        Spacer(minLength: 0)
                        if let date = figures.observedAt {
                            Text(PriceFormatting.shortDate(date)).monospacedDigit()
                        }
                    }
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                }
                if isLoading { ProgressView() }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(isLoading)
        .accessibilityIdentifier("search.basic.\(summary.basicType)")
    }
}

private struct CatalogArticleRow: View {
    let model: PriceListModel
    let entry: CatalogEntry
    let product: GroceryProduct
    let isLoadingBasic: Bool
    let openBasic: (BasicSummary) -> Void
    let open: () -> Void

    /// Ohne jeden Preis: „Noch kein Preis“, vergleichbarer Basics-Preis und „Preis melden“.
    private var isUnpriced: Bool { product.prices.isEmpty && entry.hasPrice != true }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            articleLine
            if isUnpriced {
                unpricedActions
                    .padding(.leading, 60)
            }
        }
        .padding(.vertical, 4)
    }

    private var unpricedActions: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let comparable = UnpricedCatalog.comparable(basicType: entry.basicType, summaries: model.basicSummaries,
                                                            lowest: model.basicLowestOffers) {
                // Vergleichspreis mit dem Datum genau dieser Beobachtung, klein rechts.
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Button { openBasic(comparable.summary) } label: {
                        Text(comparable.text)
                            .font(.caption.weight(.semibold))
                            .underline()
                            .foregroundStyle(AppColors.accent)
                            .multilineTextAlignment(.leading)
                    }
                    .buttonStyle(.borderless)
                    .disabled(isLoadingBasic)
                    .accessibilityHint("Öffnet den Produkttyp mit den Preisen je Markt.")
                    .accessibilityIdentifier("search.article.comparable.\(entry.id.uuidString)")
                    Spacer(minLength: 0)
                    ObservedDate(date: comparable.observedAt)
                }
            }
            PriceReportButton(model: model, gtin: entry.gtin)
                .font(.subheadline.weight(.semibold))
                .buttonStyle(.bordered)
                .tint(AppColors.ink)
        }
    }

    private var articleLine: some View {
        HStack(spacing: 10) {
            Button(action: open) {
                HStack(spacing: 12) {
                    ProductImage(url: product.imageURL, category: product.category, size: 48,
                         tile: ProductTileText(product: product))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(product.name).font(.subheadline.weight(.semibold))
                        Text(product.packageSize).font(.caption).foregroundStyle(AppColors.inkSecondary)
                        if let price = product.cheapestPrice() {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(price.marketName) · \(PriceFormatting.euro(price.price))")
                                    .font(.subheadline.weight(.semibold)).monospacedDigit()
                                Spacer(minLength: 0)
                                ObservedDate(observation: price)
                            }
                        } else if isUnpriced {
                            Text(UnpricedCatalog.noPriceLabel)
                                .font(.caption.weight(.semibold)).foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            Button { model.toggleShopping(product) } label: {
                Image(systemName: model.shoppingIDs.contains(product.id) ? "checkmark" : "plus")
                    .foregroundStyle(AppColors.accent)
                    .frame(minWidth: 44, minHeight: 44)
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(model.shoppingIDs.contains(product.id) ? "Von der Liste entfernen" : "Auf die Liste")
        }
    }
}

private enum CatalogSelection: Identifiable {
    case article(CatalogEntry)
    case searchHit(ArticleSearchHit)

    var id: UUID {
        switch self {
        case .article(let entry): entry.id
        case .searchHit(let hit): hit.id
        }
    }

    var name: String {
        switch self {
        case .article(let entry): entry.name
        case .searchHit(let hit): hit.name
        }
    }
}

private struct CatalogProductDetail: View {
    let model: PriceListModel
    let selection: CatalogSelection
    @Environment(\.dismiss) private var dismiss
    @State private var product: GroceryProduct?
    @State private var isLoading = true
    @State private var couldNotLoad = false
    @State private var attempt = 0

    var body: some View {
        Group {
            if let product {
                ProductDetailSheet(model: model, product: product)
            } else {
                NavigationStack {
                    List {
                        Group {
                            Text(selection.name).font(.headline)
                            if isLoading {
                                ProgressView("Preisbeobachtungen werden geladen …")
                            } else if couldNotLoad {
                                Text("Preisdetails sind gerade nicht verfügbar.")
                                Button("Erneut versuchen") { attempt += 1 }
                            } else {
                                Text("Für diesen Artikel liegt noch keine Preisbeobachtung vor.")
                            }
                        }
                        .listRowBackground(AppColors.card)
                    }
                    .korbloScreen()
                    .navigationTitle("Katalogartikel")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Schließen") { dismiss() }
                        }
                    }
                }
            }
        }
        .task(id: attempt) {
            isLoading = true
            couldNotLoad = false
            defer { if !Task.isCancelled { isLoading = false } }
            do {
                let loaded: GroceryProduct?
                switch selection {
                case .article(let entry): loaded = try await model.loadSearchProduct(for: entry)
                case .searchHit(let hit): loaded = try await model.loadSearchProduct(for: hit)
                }
                try Task.checkCancellation()
                product = loaded
            } catch {
                if !Task.isCancelled { couldNotLoad = true }
            }
        }
    }
}
