import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Gemeinsamer Katalog-Lader für Suche und Kategorie-Seite. Die einzelnen Karten stehen in
// ProductListRow.swift und ProductCard.swift.

enum CatalogSearchKind: String {
    case catWet = "cat_wet"
    case catDry = "cat_dry"
    case catSnack = "cat_snack"
    case catSupplement = "cat_supplement"
    case waterStill = "water_still"
    case waterMedium = "water_medium"
    case waterSparkling = "water_sparkling"
    case waterFlavoured = "water_flavoured"
    case chocolateTablet = "chocolate_tablet"
    case chocolatePraline = "chocolate_praline"
    case chocolateBar = "chocolate_bar"

    var label: String {
        switch self {
        case .catWet: "Nassfutter"
        case .catDry: "Trockenfutter"
        case .catSnack: "Katzensnack"
        case .catSupplement: "Ergänzungsfutter"
        case .waterStill: "Still"
        case .waterMedium: "Medium"
        case .waterSparkling: "Sprudel"
        case .waterFlavoured: "Mit Geschmack"
        case .chocolateTablet: "Tafelschokolade"
        case .chocolatePraline: "Pralinen"
        case .chocolateBar: "Schokoriegel"
        }
    }

    var searchTerm: String {
        switch self {
        case .catWet: "Katzen-Nassfutter"
        case .catDry: "Katzen-Trockenfutter"
        case .catSnack: "Katzensnacks"
        case .catSupplement: "Katzen-Ergänzungsfutter"
        case .waterStill: "Stilles Wasser"
        case .waterMedium: "Wasser Medium"
        case .waterSparkling: "Spritziges Wasser"
        case .waterFlavoured: "Wasser mit Geschmack"
        default: label
        }
    }
}

/// Abfrage an den Katalog: Suchwort, Kategorie und ob der Katalog gerade durchsucht wird.
/// `onlyPriced` beginnt mit Preisen. Die Textsuche kann nach einer leeren Seite den Katalog erweitern.
/// Der Scan behält seine eigene Produktöffnung.
struct CatalogQuery: Equatable, Sendable {
    let term: String
    let category: String?
    let enabled: Bool
    var onlyPriced = true
    var includesUnpriced = false
    var fallbackToUnpriced = false

    private var isGTIN: Bool {
        [8, 12, 13, 14].contains(term.count) && term.utf8.allSatisfy { (48...57).contains($0) }
    }

    @MainActor
    func loadPage(
        after cursor: CatalogCursor?, withUnpriced: Bool,
        browse: @MainActor (CatalogCursor?, Bool) async throws -> CatalogPage
    ) async throws -> (page: CatalogPage, includesUnpriced: Bool) {
        let priced = onlyPriced && !withUnpriced
        let page = try await browse(cursor, priced)
        try Task.checkCancellation()
        guard fallbackToUnpriced, priced, cursor == nil, !term.isEmpty, !isGTIN,
              page.entries.isEmpty, page.next == nil else { return (page, withUnpriced) }
        let broader = try await browse(nil, false)
        try Task.checkCancellation()
        return (broader, true)
    }

    func matchingEntries(_ entries: [CatalogEntry]) -> [CatalogEntry] {
        isGTIN ? entries.filter { $0.gtin == term } : entries
    }

    func searchKindLabel(for entry: CatalogEntry) -> String? {
        guard !term.isEmpty, !isGTIN, let raw = entry.searchKind,
              let kind = CatalogSearchKind(rawValue: raw) else { return nil }
        // Das Feld bestimmt die Art. Die Namensprüfung unterdrückt nur Wiederholungen in der Zeile.
        let shown = switch kind {
        case .waterStill: "still(?:e|en|er|es)?"
        case .waterSparkling: "sprudel(?:wasser)?"
        default: NSRegularExpression.escapedPattern(for: kind.label)
        }
        let pattern = #"\b\#(shown)\b"#
        let alreadyInName = entry.name.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
        return alreadyInName ? nil : kind.label
    }

    /// Verwendet die gefilterten Artikel der ersten Treffergruppe in ihrer Anzeigereihenfolge.
    func searchKindSuggestions(in articles: [CatalogArticle]) -> [CatalogSearchKind] {
        guard enabled else { return [] }
        let broadTerm = term.lowercased().replacingOccurrences(of: "&", with: " & ")
            .split(whereSeparator: \.isWhitespace).joined(separator: " ")
        let prefix: String
        switch broadTerm {
        case "schokolade", "schokolade & riegel": prefix = "chocolate_"
        case "wasser": prefix = "water_"
        case "katzenfutter": prefix = "cat_"
        default: return []
        }
        var kinds: [CatalogSearchKind] = []
        for article in articles {
            guard let raw = article.entry.searchKind, raw.hasPrefix(prefix),
                  let kind = CatalogSearchKind(rawValue: raw), !kinds.contains(kind) else { continue }
            kinds.append(kind)
            if kinds.count == 3 { break }
        }
        return kinds
    }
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
    private(set) var hasLoadedPage = false
    private(set) var includesUnpriced = false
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
        if loadedQuery != query {
            entries = []
            hasLoadedPage = false
            includesUnpriced = query.includesUnpriced
        }
        loadedQuery = query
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
            let cursor = nextPage
            let withUnpriced = cursor == nil ? query.includesUnpriced : includesUnpriced
            let result = try await query.loadPage(after: cursor, withUnpriced: withUnpriced) { after, onlyPriced in
                guard token == generation else { throw CancellationError() }
                return try await model.browseCatalog(term: query.term, category: query.category, after: after,
                                                     onlyPriced: onlyPriced)
            }
            guard token == generation else { return }
            if cursor == nil { entries = [] }
            var known = Set(entries.map(\.id))
            entries += result.page.entries.filter { known.insert($0.id).inserted }
            nextPage = result.page.next
            hasLoadedPage = true
            includesUnpriced = result.includesUnpriced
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

    /// Artikel in der Reihenfolge des Servers. In der Preissuche muss ein Preis geladen oder durch den
    /// Katalog bestätigt sein. Die erweiterte Suche führt auch Artikel ohne Preis auf.
    /// Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) zeigen sich als eine Zeile.
    /// `shown`: Artikel, die schon als Treffer mit Preis darüber stehen.
    static func rows(entries: [CatalogEntry], products: [GroceryProduct], excluding shown: Set<String>,
                     includesUnpriced: Bool = false) -> [CatalogArticle] {
        guard !entries.isEmpty else { return [] }
        let observed = Dictionary(products.map { ($0.id.lowercased(), $0) }, uniquingKeysWith: { first, _ in first })
        let rows: [CatalogArticle] = entries.compactMap { entry -> CatalogArticle? in
            let id = entry.id.uuidString
            guard !shown.contains(id) else { return nil }
            return CatalogArticle(entry: entry, product: entry.product(prices: observed[id.lowercased()]?.prices ?? []))
        }
        let merged = ProductFamilies.mergeDuplicates(rows) { $0.entry.familyInfo(hasPrice: $0.hasPrice) }
        return includesUnpriced ? merged : merged.filter(\.hasPrice)
    }

    /// Nach einem Scan: Findet der Katalog zum Barcode nur Artikel ohne Preis, öffnet sich der erste davon als
    /// Produktseite, damit man einen Preis melden kann. nil, sobald ein Treffer mit Preis da ist.
    static func scanTarget(entries: [CatalogEntry], products: [GroceryProduct]) -> CatalogEntry? {
        guard rows(entries: entries, products: products, excluding: []).isEmpty else { return nil }
        return entries.first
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
    var suggestions: SearchKindSuggestions? = nil
    /// „Mehr Artikel anzeigen“ (nächste Seite des Katalogs); die Suche blendet es aus, solange ihre Gruppe noch
    /// auf sechs Treffer gekürzt ist und darunter „Mehr zeigen“ steht.
    var showsLoadMore = true
    /// Artikel, dessen Produktseite sich gleich öffnet (Scan auf einen Artikel ohne Preis); danach `onAutoOpen`.
    var autoOpen: CatalogEntry? = nil
    var onAutoOpen: () -> Void = {}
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
                        CatalogArticleCard(model: model, article: article,
                                           searchKindLabel: query.searchKindLabel(for: article.entry)) {
                            selection = .article(article.entry)
                        }
                        if let suggestions, suggestions.afterArticle == article.id {
                            suggestions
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
        .onChange(of: autoOpen?.id, initial: true) {
            guard let autoOpen else { return }
            selection = .article(autoOpen)
            onAutoOpen()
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
                Text(pager.hasLoadedPage ? "Weitere Artikel konnten gerade nicht geladen werden."
                     : "Der Katalog konnte gerade nicht geladen werden.")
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
        } else if pager.hasMore && showsLoadMore {
            Button("Mehr Artikel anzeigen") {
                Task { await pager.loadMore(model: model) }
            }
            .buttonStyle(.korbloSecondary)
            .accessibilityIdentifier("catalog.more")
        }
    }
}
