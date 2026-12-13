import Observation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Gemeinsamer Katalog-Lader für Suche und Kategorie-Seite. Die einzelnen Karten stehen in
// ProductListRow.swift und ProductCard.swift.

/// Abfrage an den Katalog: Suchwort, Kategorie und ob der Katalog gerade durchsucht wird.
struct CatalogQuery: Equatable, Sendable {
    let term: String
    let category: String?
    let enabled: Bool
}

/// Lädt den Katalog seitenweise (`PriceListModel.browseCatalog`) für Suche und Kategorie-Seite.
/// Eine neue Abfrage verwirft laufende Antworten der alten.
@MainActor
@Observable
final class CatalogPager {
    private(set) var entries: [CatalogEntry] = []
    /// Abfrage, zu der `entries` gehören; nil vor dem ersten Laden.
    private(set) var loadedQuery: CatalogQuery?
    private(set) var isLoading = false
    private(set) var failed = false
    private var nextPage: CatalogCursor?
    @ObservationIgnored private var generation = UUID()

    var hasMore: Bool { nextPage != nil }

    /// Lädt der Katalog für diese Abfrage noch (oder gleich)? Dann ist ein leeres Ergebnis noch nicht endgültig.
    func isBusy(for query: CatalogQuery) -> Bool {
        query.enabled && (loadedQuery != query || isLoading)
    }

    /// Beginnt eine Abfrage von vorn. Mit Suchwort wartet der Aufruf kurz, damit nicht jeder Buchstabe lädt.
    func reload(_ query: CatalogQuery, model: PriceListModel) async {
        guard !Task.isCancelled else { return }
        let token = UUID()
        generation = token
        loadedQuery = query
        entries = []
        nextPage = nil
        failed = false
        isLoading = query.enabled
        guard query.enabled else { return }
        if !query.term.isEmpty {
            do {
                try await Task.sleep(for: .milliseconds(220))
            } catch {
                if token == generation { isLoading = false }
                return
            }
        }
        guard token == generation else { return }
        isLoading = false
        await loadPage(token: token, model: model)
    }

    /// Nächste Seite der laufenden Abfrage; nach einem Fehler derselbe Abruf noch einmal.
    func loadMore(model: PriceListModel) async {
        await loadPage(token: generation, model: model)
    }

    private func loadPage(token: UUID, model: PriceListModel) async {
        guard token == generation, let query = loadedQuery, query.enabled, !isLoading else { return }
        isLoading = true
        failed = false
        defer { if token == generation { isLoading = false } }
        do {
            let page = try await model.browseCatalog(term: query.term, category: query.category, after: nextPage)
            try Task.checkCancellation()
            guard token == generation else { return }
            var known = Set(entries.map(\.id))
            entries += page.entries.filter { known.insert($0.id).inserted }
            nextPage = page.next
        } catch {
            if token == generation && !Task.isCancelled { failed = true }
        }
    }
}

/// Katalogartikel als Zeile: der Eintrag und sein Produkt mit den schon geladenen Preisen.
struct CatalogArticle: Identifiable {
    let entry: CatalogEntry
    let product: GroceryProduct

    var id: UUID { entry.id }
    /// Hat der Artikel einen öffentlichen Preis (geladen oder laut Katalog)?
    var hasPrice: Bool { !product.prices.isEmpty || entry.hasPrice == true }

    /// Je geladener Menge erst die Artikel mit Preis, dann die ohne (in der Reihenfolge des Servers).
    /// Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) zeigen sich als eine Zeile.
    /// `shown`: Artikel, die schon als Treffer mit Preis darüber stehen.
    static func rows(entries: [CatalogEntry], products: [GroceryProduct], excluding shown: Set<String>) -> [CatalogArticle] {
        guard !entries.isEmpty else { return [] }
        let observed = Dictionary(products.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let rows: [CatalogArticle] = entries.compactMap { entry -> CatalogArticle? in
            let id = entry.id.uuidString
            guard !shown.contains(id) else { return nil }
            return CatalogArticle(entry: entry, product: entry.product(prices: observed[id]?.prices ?? []))
        }
        let merged = ProductFamilies.mergeDuplicates(rows) { $0.entry.familyInfo(hasPrice: $0.hasPrice) }
        return UnpricedCatalog.pricedFirst(merged) { $0.hasPrice }
    }
}

/// Artikel aus dem Katalog unter den Treffern mit Preis: Zeilen, Server-Treffer, „Mehr Artikel anzeigen“ und
/// das Blatt, das die Preise eines Katalogartikels lädt.
struct CatalogArticleList: View {
    let model: PriceListModel
    let pager: CatalogPager
    /// Abfrage des Screens; solange der Katalog noch eine andere geladen hat, steht hier nur „wird geladen“.
    let query: CatalogQuery
    /// Überschrift, wenn darüber schon Treffer mit Preis stehen („Weitere Artikel“).
    var title: String? = nil
    let articles: [CatalogArticle]
    /// Server-Treffer der Suche, wenn der Katalog selbst nichts liefert.
    var hits: [ArticleSearchHit] = []
    @State private var selection: CatalogSelection?

    private var isCurrent: Bool { pager.loadedQuery == query }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if let title, isCurrent, !articles.isEmpty || !hits.isEmpty {
                SectionHeader(title: title)
            }
            if isCurrent {
                LazyVStack(spacing: Metrics.Space.three) {
                    ForEach(articles) { article in
                        CatalogArticleCard(model: model, article: article) {
                            selection = .article(article.entry)
                        }
                    }
                    ForEach(hits) { hit in
                        CatalogHitCard(hit: hit) {
                            selection = .searchHit(hit)
                        }
                    }
                }
            }
            status
        }
        .sheet(item: $selection) { selection in
            CatalogProductDetail(model: model, selection: selection)
                .presentationDragIndicator(.visible)
        }
    }

    @ViewBuilder
    private var status: some View {
        if !isCurrent || pager.isLoading {
            ProgressView("Artikel werden geladen …")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
                .frame(maxWidth: .infinity, minHeight: Metrics.touch)
        } else if pager.failed {
            VStack(spacing: Metrics.Space.two) {
                Text("Weitere Artikel konnten gerade nicht geladen werden. Prüfe deine Internetverbindung.")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .accessibilityIdentifier("catalog.failed")
                Button("Katalog erneut laden") {
                    Task { await pager.loadMore(model: model) }
                }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("catalog.retry")
            }
        } else if pager.hasMore {
            Button("Mehr Artikel anzeigen") {
                Task { await pager.loadMore(model: model) }
            }
            .buttonStyle(.korbloSecondary)
            .accessibilityIdentifier("catalog.more")
        }
    }
}
