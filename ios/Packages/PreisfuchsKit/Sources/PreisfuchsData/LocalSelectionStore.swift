import Foundation
import PreisfuchsDomain

public struct LocalSelections: Codable, Equatable, Sendable {
    public var shopping: [GroceryProduct]
    public var favorites: [GroceryProduct]
    public init(shopping: [GroceryProduct] = [], favorites: [GroceryProduct] = []) {
        self.shopping = shopping
        self.favorites = favorites
    }
}

/// JSON snapshots retain names, sources and observation dates even after an offline restart.
/// Main-actor-owned storage matches the UI model; no UserDefaults crosses actor boundaries.
@MainActor
public struct LocalSelectionStore {
    private let defaults: UserDefaults
    private let key: String
    private let legacyKey: String

    public init(defaults: UserDefaults = .standard, namespace: String) {
        self.defaults = defaults
        key = "korbwert.selections.v2.\(namespace)"
        legacyKey = "korbwert.selections.v1.\(namespace)"
    }

    public func load() throws -> LocalSelections {
        if let data = defaults.data(forKey: key) {
            return try JSONDecoder().decode(LocalSelections.self, from: data)
        }
        guard let data = defaults.data(forKey: legacyKey) else { return LocalSelections() }
        let legacy = try JSONDecoder().decode(LocalSelections.self, from: data)
        return LocalSelections(shopping: legacy.shopping.map(withoutLegacyPhoto),
                               favorites: legacy.favorites.map(withoutLegacyPhoto))
    }

    public func save(_ selections: LocalSelections) throws {
        defaults.set(try JSONEncoder().encode(selections), forKey: key)
    }

    /// Key holding a copy of unreadable selections; `save` never writes it.
    public var backupKey: String { "\(key).backup" }

    /// Keeps unreadable stored JSON before the next `save` replaces it: the raw data is copied to
    /// `backupKey` unless a backup already exists (the first one is never overwritten).
    /// - Returns: `true` when unreadable data is kept on this device.
    @discardableResult
    public func preserveUnreadableData() -> Bool {
        if let data = defaults.data(forKey: key) {
            guard (try? JSONDecoder().decode(LocalSelections.self, from: data)) == nil else { return false }
            if defaults.object(forKey: backupKey) == nil { defaults.set(data, forKey: backupKey) }
            return true
        }
        // `save` only writes the current key, so unreadable legacy data stays where it is.
        guard let legacy = defaults.data(forKey: legacyKey) else { return false }
        return (try? JSONDecoder().decode(LocalSelections.self, from: legacy)) == nil
    }

    private func withoutLegacyPhoto(_ product: GroceryProduct) -> GroceryProduct {
        GroceryProduct(id: product.id, name: product.name, category: product.category,
                       packageSize: product.packageSize, symbolName: product.symbolName,
                       prices: product.prices, brandName: product.brandName, brandType: product.brandType)
    }
}
