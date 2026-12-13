import Foundation

/// Built once per catalog load. Querying does no networking or repeated normalization.
///
/// Durchsucht werden Name, Marke und Packung, wie in der Android-App. Der Kategoriename zählt nicht mit:
/// „milch“ fände sonst alles aus „Milch, Molkerei & Eier“ (Butter, Joghurt, Eier). Treffer bleiben in der
/// Reihenfolge des Katalogs; Artikel ohne gültigen Preis (z. B. kein Markt im Umkreis) stehen dahinter
/// (docs/SUCHE.md, „Empfohlen“).
public struct CatalogSearch: Sendable {
    private let entries: [(product: GroceryProduct, words: [Substring], hasPrice: Bool)]

    public init(products: [GroceryProduct], now: Date = .now) {
        entries = products.map {
            ($0, SearchWords.split(Self.normalized("\($0.name) \($0.brandName ?? "") \($0.packageSize)")),
             $0.cheapestPrice(now: now) != nil)
        }
    }

    public func products(matching query: String) -> [GroceryProduct] {
        let terms = SearchWords.split(Self.normalized(query))
        let found = terms.isEmpty ? entries : entries.filter { SearchWords.matches(terms, in: $0.words) }
        return found.filter(\.hasPrice).map(\.product) + found.filter { !$0.hasPrice }.map(\.product)
    }

    public func suggestions(for query: String, limit: Int = 6) -> [GroceryProduct] {
        let terms = SearchWords.split(Self.normalized(query))
        guard !terms.isEmpty, limit > 0 else { return [] }
        var result: [GroceryProduct] = []
        for entry in entries where SearchWords.matches(terms, in: entry.words) {
            result.append(entry.product)
            if result.count == limit { break }
        }
        return result
    }

    private static func normalized(_ value: String) -> String {
        value.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "de_DE"))
            .lowercased()
    }
}
