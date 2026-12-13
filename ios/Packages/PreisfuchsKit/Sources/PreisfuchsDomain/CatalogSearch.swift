import Foundation

/// Built once per catalog load. Querying does no networking or repeated normalization.
///
/// Durchsucht werden Name, Marke und Packung, wie in der Android-App. Der Kategoriename zählt nicht mit:
/// „milch“ fände sonst alles aus „Milch, Molkerei & Eier“ (Butter, Joghurt, Eier). Reihenfolge („Empfohlen“,
/// Regel „Suche“, Punkt 4 in docs/APP_ABGLEICH.md): Artikel mit gültigem Preis vor denen ohne (z. B. kein Markt
/// im Umkreis); darin erst die Sache selbst („Milch“, „Vollmilch“), dann Treffer nur am Wortanfang
/// („Milchschokolade“); sonst die Reihenfolge des Katalogs.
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
        guard !terms.isEmpty else {
            return entries.filter(\.hasPrice).map(\.product) + entries.filter { !$0.hasPrice }.map(\.product)
        }
        let found = entries.enumerated().compactMap { index, entry -> (index: Int, group: Int, product: GroceryProduct)? in
            guard SearchWords.matches(terms, in: entry.words) else { return nil }
            let group = (entry.hasPrice ? 0 : 2) + SearchWords.matchRank(terms, in: entry.words)
            return (index, group, entry.product)
        }
        return found.sorted { $0.group != $1.group ? $0.group < $1.group : $0.index < $1.index }.map(\.product)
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
