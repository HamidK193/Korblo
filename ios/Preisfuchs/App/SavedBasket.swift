import Foundation
import PreisfuchsDomain

struct SavedBasket: Codable, Identifiable, Equatable {
    var id = UUID()
    var name = "Korb"
    var products: [GroceryProduct] = []
    var progress = ShoppingProgressStore.Snapshot()
    var updatedAt = Date.now
    var isSeed = false
    /// Eine Serverliste ist immer an das Konto gebunden, aus dem sie stammt.
    var link: BasketLink?

    static func displayName(_ name: String) -> String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "Korb" : String(trimmed.prefix(40))
    }
}

struct SavedBaskets: Codable {
    var activeID: UUID
    var baskets: [SavedBasket]
    var pendingDeletes: [BasketLink] = []

    init(first: SavedBasket) {
        activeID = first.id
        baskets = [first]
    }

    var active: SavedBasket {
        get { baskets.first { $0.id == activeID } ?? baskets[0] }
        set {
            if let index = baskets.firstIndex(where: { $0.id == newValue.id }) {
                baskets[index] = newValue
            }
        }
    }
}

struct BasketLink: Codable, Equatable {
    let owner: UUID
    let listID: UUID
    var householdID: UUID?
    var baseName: String?
    var baseItems: [String: BasketLine] = [:]
    var readOnly = false
    var personal = true
    var detached: Bool?
    /// Gemeinsame Körbe: wer welchen Artikel hinzugefügt oder abgehakt hat (Schlüssel: Artikel-ID im Korb).
    var authors: [String: BasketItemAuthors]?
}

struct BasketLine: Codable, Equatable, Sendable {
    let quantity: Int
    let checked: Bool

    static func merge(base: [String: Self], local: [String: Self], remote: [String: Self]) -> [String: Self] {
        let ids = Set(base.keys).union(local.keys).union(remote.keys)
        var merged: [String: Self] = [:]
        for id in ids {
            merged[id] = local[id] == base[id] ? remote[id] : local[id]
        }
        return merged
    }

    static func join(local: [String: Self], remote: [String: Self]) -> [String: Self] {
        remote.merging(local) { current, added in
            Self(quantity: max(current.quantity, added.quantity), checked: current.checked || added.checked)
        }
    }
}

extension SavedBasket {
    static func localProductID(_ remote: String) -> String {
        UUID(uuidString: remote)?.uuidString ?? remote
    }

    var syncLines: [String: BasketLine] {
        var lines: [String: BasketLine] = [:]
        for product in products {
            let id: String
            if let article = UUID(uuidString: product.id) {
                id = article.uuidString.lowercased()
            } else if product.id.range(of: "^[a-z0-9][a-z0-9_]*$", options: .regularExpression) != nil,
                      !product.id.contains("__") {
                id = product.id
            } else {
                continue
            }
            lines[id] = BasketLine(quantity: progress.quantities[product.id] ?? 1,
                                   checked: progress.checkedIDs.contains(product.id))
        }
        return lines
    }
}
