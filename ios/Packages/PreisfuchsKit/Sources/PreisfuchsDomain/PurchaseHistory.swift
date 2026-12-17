import Foundation

/// Was der Nutzer immer wieder kauft, nur auf dem Gerät gezählt (docs/UX_V3_EINFACH.md, Grundregel 6): wie oft ein
/// Artikel in den Korb kam, wie oft er beim Einkauf abgehakt war und in welchen Ketten eingekauft wurde. Kein
/// KI-Modell und kein Profil auf dem Server; „lernen“ heißt zählen. Daraus entstehen auf Start „Oft gekauft“ und
/// die Reihenfolge von „Angebote für dich“.
public struct PurchaseHistory: Codable, Equatable, Sendable {
    public struct Entry: Codable, Equatable, Sendable {
        /// Letzter bekannter Stand des Artikels, damit „Oft gekauft“ ihn auch zeigen kann, wenn er gerade
        /// nicht im Korb liegt; die Ansicht nimmt, wenn möglich, den frisch geladenen Artikel.
        public var product: GroceryProduct
        /// So oft in den Korb gelegt.
        public var added: Int
        /// So oft beim Abschluss eines Einkaufs abgehakt.
        public var bought: Int
        public var lastUsed: Date

        /// Ein Kauf zählt doppelt, ein Hineinlegen einfach.
        public var score: Int { added + 2 * bought }
    }

    /// Höchstens so viele Artikel; die mit dem kleinsten Gewicht fallen zuerst heraus.
    public static let limit = 60

    public private(set) var entries: [String: Entry]
    /// Abgeschlossene Einkäufe je Kette (Kennung aus data/chains.json).
    public private(set) var chainTrips: [String: Int]

    public init(entries: [String: Entry] = [:], chainTrips: [String: Int] = [:]) {
        self.entries = entries
        self.chainTrips = chainTrips
    }

    public var isEmpty: Bool { entries.isEmpty && chainTrips.isEmpty }

    /// Artikel kam in den Korb.
    public mutating func recordAdded(_ product: GroceryProduct, at date: Date = .now) {
        var entry = entries[product.id] ?? Entry(product: product, added: 0, bought: 0, lastUsed: date)
        entry.product = product
        entry.added += 1
        entry.lastUsed = max(entry.lastUsed, date)
        entries[product.id] = entry
        prune()
    }

    /// Einkauf abgeschlossen: abgehakte Artikel zählen als gekauft, die Ketten des Plans als besucht.
    public mutating func recordTrip(bought products: [GroceryProduct], chainIDs: [String], at date: Date = .now) {
        for product in products {
            var entry = entries[product.id] ?? Entry(product: product, added: 0, bought: 0, lastUsed: date)
            entry.product = product
            entry.bought += 1
            entry.lastUsed = max(entry.lastUsed, date)
            entries[product.id] = entry
        }
        for chain in Set(chainIDs) where !chain.isEmpty {
            chainTrips[chain, default: 0] += 1
        }
        prune()
    }

    /// „Oft gekauft“: höchstes Gewicht zuerst, bei Gleichstand das zuletzt genutzte, dann die Kennung.
    public func frequent(limit: Int = 12) -> [Entry] {
        Array(entries.values.sorted(by: Self.order).prefix(limit))
    }

    /// Gewicht je Kategorie aus allen gezählten Artikeln.
    public var categoryWeights: [String: Int] {
        entries.values.reduce(into: [:]) { weights, entry in
            weights[entry.product.category, default: 0] += entry.score
        }
    }

    /// Sortiert Angebote für „Angebote für dich“: zuerst nach Gewicht der Kategorie und der Kette, sonst in der
    /// gegebenen Reihenfolge. Ohne Verlauf bleibt die Reihenfolge unverändert (allgemeine Angebote der Woche).
    public func personalized<T>(_ items: [T], category: (T) -> String, chainID: (T) -> String?) -> [T] {
        guard !isEmpty else { return items }
        let categories = categoryWeights
        let scored = items.enumerated().map { offset, item in
            (item: item, offset: offset,
             score: (categories[category(item)] ?? 0) + (chainID(item).flatMap { chainTrips[$0] } ?? 0) * 2)
        }
        return scored
            .sorted { left, right in
                left.score != right.score ? left.score > right.score : left.offset < right.offset
            }
            .map(\.item)
    }

    private mutating func prune() {
        guard entries.count > Self.limit else { return }
        let kept = entries.values.sorted(by: Self.order).prefix(Self.limit)
        entries = Dictionary(uniqueKeysWithValues: kept.map { ($0.product.id, $0) })
    }

    private static func order(_ left: Entry, _ right: Entry) -> Bool {
        if left.score != right.score { return left.score > right.score }
        if left.lastUsed != right.lastUsed { return left.lastUsed > right.lastUsed }
        return left.product.id < right.product.id
    }
}
