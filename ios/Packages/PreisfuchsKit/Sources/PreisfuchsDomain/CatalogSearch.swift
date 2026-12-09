import Foundation

/// Built once per catalog load. Querying does no networking or repeated normalization.
public struct CatalogSearch: Sendable {
    private let entries: [(product: GroceryProduct, words: [Substring])]

    public init(products: [GroceryProduct]) {
        entries = products.map {
            ($0, SearchWords.split(Self.normalized("\($0.name) \($0.brandName ?? "") \($0.category) \($0.packageSize)")))
        }
    }

    public func products(matching query: String) -> [GroceryProduct] {
        let terms = SearchWords.split(Self.normalized(query))
        guard !terms.isEmpty else { return entries.map(\.product) }
        return entries.filter { SearchWords.matches(terms, in: $0.words) }.map(\.product)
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
