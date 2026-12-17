import Foundation
import Observation
import PreisfuchsDomain

/// Gerätelokaler Zähler für „Oft gekauft“ und „Angebote für dich“ (docs/UX_V3_EINFACH.md, Grundregel 6): nur in
/// den UserDefaults, nie auf dem Server. Kann der Stand nicht gelesen werden, beginnt das Zählen neu; der Fehler
/// stört den Einkauf nicht.
@MainActor
@Observable
final class PurchaseHistoryStore {
    private let defaults: UserDefaults
    private let storageKey: String
    private(set) var history = PurchaseHistory()

    init(defaults: UserDefaults, namespace: String) {
        self.defaults = defaults
        storageKey = "korblo.purchaseHistory.\(namespace)"
        if let data = defaults.data(forKey: storageKey),
           let saved = try? JSONDecoder().decode(PurchaseHistory.self, from: data) {
            history = saved
        }
    }

    func recordAdded(_ product: GroceryProduct) {
        var updated = history
        updated.recordAdded(product)
        persist(updated)
    }

    func recordTrip(bought products: [GroceryProduct], chainIDs: [String]) {
        var updated = history
        updated.recordTrip(bought: products, chainIDs: chainIDs)
        persist(updated)
    }

    private func persist(_ updated: PurchaseHistory) {
        history = updated
        if let data = try? JSONEncoder().encode(updated) {
            defaults.set(data, forKey: storageKey)
        }
    }
}
