import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Kategorie-Seite (von der Startseite und aus der Suche): Kopf mit Pastellkreis, eine Zeile mit Anzahl,
/// Sortierung und dem Umschalter Kacheln ↔ Zeilen, darunter die Produkte der Kategorie mit Preis
/// (günstigste zuerst) und – mit Katalog – weitere Artikel ohne geladenen Preis.
struct CategoryScreen: View {
    @Environment(\.appLanguage) private var language
    let model: PriceListModel
    let category: String
    @AppStorage(ResultLayout.storageKey) private var layout = ResultLayout.tiles
    @State private var sort = CatalogSort.price
    @State private var pager = CatalogPager()

    private var query: CatalogQuery {
        CatalogQuery(term: "", category: category, enabled: model.canBrowseCatalog)
    }

    /// Sortierungen der Seite; „Empfohlen“ (Reihenfolge der Suche) gibt es hier nicht.
    private var sortOptions: [CatalogSort] {
        model.sortOptions.filter { $0 != .recommended }
    }

    /// Produkte der Kategorie mit Preis in der gewählten Reihenfolge.
    private var pricedProducts: [GroceryProduct] {
        var filters = CatalogFilters()
        filters.sort = sort
        let inCategory = model.products.filter { $0.category == category }
        return filters.apply(to: inCategory, stores: model.storeDistances).filter { $0.hasCurrentPrice() }
    }

    var body: some View {
        let current = query
        let priced = pricedProducts
        let articles = catalogArticles(for: current, excluding: priced)
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                header
                CatalogFeedback(model: model)
                bar(count: priced.count)
                if !priced.isEmpty {
                    ProductResults(model: model, products: priced, layout: layout)
                }
                if current.enabled {
                    CatalogArticleList(model: model, pager: pager, query: current,
                                       title: priced.isEmpty ? nil : "Weitere Artikel", articles: articles)
                }
                if priced.isEmpty && articles.isEmpty && isSettled(current) {
                    CatalogEmptyView(title: "Noch keine Preise",
                                     message: "In dieser Kategorie ist noch kein Preis beobachtet.",
                                     symbol: "basket", actionTitle: "Erneut laden") {
                        Task {
                            await model.reload()
                            await pager.reload(current, model: model)
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.page)
            .padding(.vertical, Metrics.Space.four)
        }
        .korbloScreen()
        .navigationTitle(CategoryStyle.title(for: category, language: language))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .task(id: current) { await pager.reload(current, model: model) }
        .refreshable {
            await model.reload()
            await pager.reload(query, model: model)
        }
    }

    /// Weitere Artikel des Katalogs, ohne die Produkte, die schon mit Preis darüber stehen.
    private func catalogArticles(for current: CatalogQuery, excluding priced: [GroceryProduct]) -> [CatalogArticle] {
        guard current.enabled, pager.loadedQuery == current else { return [] }
        return CatalogArticle.rows(entries: pager.entries, products: model.products,
                                   excluding: Set(priced.map(\.id)))
    }

    /// Nichts lädt mehr und nichts ist gescheitert: ein leeres Ergebnis ist endgültig.
    private func isSettled(_ current: CatalogQuery) -> Bool {
        !model.isLoading && model.errorMessage == nil && !pager.isBusy(for: current) && !pager.failed
            && !pager.hasMore
    }

    private var header: some View {
        HStack(spacing: Metrics.Space.three) {
            CategoryCircle(category: category, size: 56)
            Text(CategoryStyle.title(for: category, language: language))
                .korbloDisplay(24, relativeTo: .title2)
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
        }
    }

    private func bar(count: Int) -> some View {
        HStack(spacing: Metrics.Space.two) {
            (count == 1 ? Text("1 Artikel mit Preis") : Text("\(count) Artikel mit Preis"))
                .korbloText(14, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .accessibilityIdentifier("category.count")
            Spacer(minLength: Metrics.Space.two)
            Menu {
                Picker("Sortierung", selection: $sort) {
                    ForEach(sortOptions, id: \.self) { option in
                        Text(LocalizedStringKey(option.rawValue)).tag(option)
                    }
                }
            } label: {
                ResultControlLabel(title: sort.rawValue, systemImage: "arrow.up.arrow.down", showsChevron: true)
            }
            .accessibilityLabel("Sortierung: \(sort.rawValue)")
            .accessibilityIdentifier("category.sort")
            ResultLayoutToggle(layout: $layout)
        }
    }
}

#Preview("Kategorie") {
    NavigationStack {
        CategoryScreen(model: PriceListModel(environment: .demo), category: "Milchprodukte")
    }
}
