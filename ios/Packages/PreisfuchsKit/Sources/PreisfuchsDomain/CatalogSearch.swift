import Foundation

/// Built once per catalog load. Querying does no networking or repeated normalization.
///
/// Durchsucht werden Name, Marke und Packung, wie in der Android-App. Der Kategoriename zählt nicht mit:
/// „milch“ fände sonst alles aus „Milch, Molkerei & Eier“ (Butter, Joghurt, Eier). Artikel ohne gültigen Preis
/// (z. B. kein Markt im Umkreis) fehlen in Treffern und Vorschlägen (Betreiberentscheidung 14.12.2026,
/// `GroceryProduct.hasCurrentPrice`). Reihenfolge („Empfohlen“, Regel „Suche“, Punkt 4 in docs/APP_ABGLEICH.md):
/// erst die Sache selbst („Milch“, „Vollmilch“), dann Treffer nur am Wortanfang („Milchschokolade“); sonst die
/// Reihenfolge des Katalogs.
public struct CatalogSearch: Sendable {
    private let entries: [(product: GroceryProduct, words: [Substring])]

    public init(products: [GroceryProduct], now: Date = .now) {
        entries = products.filter { $0.hasCurrentPrice(now: now) }.map {
            ($0, SearchWords.split(Self.normalized("\($0.name) \($0.brandName ?? "") \($0.packageSize)")))
        }
    }

    public func products(matching query: String) -> [GroceryProduct] {
        let terms = SearchWords.split(Self.normalized(query))
        guard !terms.isEmpty else { return entries.map(\.product) }
        let found = entries.enumerated().compactMap { index, entry -> (index: Int, group: Int, product: GroceryProduct)? in
            guard SearchWords.matches(terms, in: entry.words) else { return nil }
            return (index, SearchWords.matchRank(terms, in: entry.words), entry.product)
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
