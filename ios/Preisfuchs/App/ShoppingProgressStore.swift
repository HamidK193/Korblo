import Foundation
import Observation
import PreisfuchsDomain

/// Device-local shopping state; checking off never removes the saved product.
@MainActor
@Observable
final class ShoppingProgressStore {
    struct Snapshot: Codable, Equatable {
        var checkedIDs: Set<String> = []
        var quantities: [String: Int] = [:]
        /// Marktwahl der Liste (docs/LISTE_PLAN.md); fehlt = automatisch der günstigste Markt.
        var planChoice: ListPlanChoice?
    }
    private let defaults: UserDefaults
    private let storageKey: String
    private var saved = Snapshot()
    @ObservationIgnored var allowsChecking: (() -> Bool)?
    @ObservationIgnored var onChange: (() -> Void)?
    var snapshot: Snapshot { saved }

    func select(_ snapshot: Snapshot) { saved = snapshot }
    private(set) var message: String?

    init(defaults: UserDefaults, namespace: String) {
        self.defaults = defaults
        storageKey = "korbwert.shoppingProgress.\(namespace)"
        if let data = defaults.data(forKey: storageKey) {
            do {
                saved = try JSONDecoder().decode(Snapshot.self, from: data)
                saved.quantities = saved.quantities.mapValues { min(99, max(1, $0)) }
            } catch {
                message = "Der Einkaufsfortschritt konnte nicht gelesen werden."
            }
        }
    }
    var quantities: [String: Int] { saved.quantities }
    func quantity(for id: String) -> Int { saved.quantities[id] ?? 1 }
    func isChecked(_ id: String) -> Bool { saved.checkedIDs.contains(id) }
    var planChoice: ListPlanChoice { saved.planChoice ?? .auto }

    func setPlanChoice(_ choice: ListPlanChoice) {
        var updated = saved
        updated.planChoice = choice == .auto ? nil : choice
        persist(updated)
    }

    func toggle(_ id: String) {
        guard allowsChecking?() != false else { return }
        var updated = saved
        if !updated.checkedIDs.insert(id).inserted { updated.checkedIDs.remove(id) }
        persist(updated)
    }
    func setQuantity(_ quantity: Int, for id: String) {
        var updated = saved
        updated.quantities[id] = min(99, max(1, quantity))
        persist(updated)
    }
    func remove(_ id: String) {
        var updated = saved
        updated.checkedIDs.remove(id)
        updated.quantities.removeValue(forKey: id)
        persist(updated)
    }
    /// Haken und Mengen geleerter Artikel, damit „Rückgängig“ sie zurückholen kann.
    struct Removed: Sendable, Equatable {
        var checkedIDs: Set<String> = []
        var quantities: [String: Int] = [:]
    }

    /// Entfernt Haken und Mengen mehrerer Artikel auf einmal (Korb leeren) und gibt sie zurück.
    func removeAll(_ ids: Set<String>) -> Removed {
        var updated = saved
        let removed = Removed(checkedIDs: updated.checkedIDs.intersection(ids),
                              quantities: updated.quantities.filter { ids.contains($0.key) })
        updated.checkedIDs.subtract(ids)
        for id in ids { updated.quantities.removeValue(forKey: id) }
        persist(updated)
        return removed
    }

    /// Setzt Haken und Mengen zurück, aber nur für `ids` (Artikel, die inzwischen neu im Korb liegen, bleiben).
    func restore(_ removed: Removed, only ids: Set<String>) {
        var updated = saved
        updated.checkedIDs.formUnion(removed.checkedIDs.intersection(ids))
        for (id, quantity) in removed.quantities where ids.contains(id) {
            updated.quantities[id] = quantity
        }
        persist(updated)
    }

    func resetChecks() {
        guard allowsChecking?() != false else { return }
        var updated = saved
        updated.checkedIDs = []
        persist(updated)
    }
    private func persist(_ updated: Snapshot) {
        do {
            let data = try JSONEncoder().encode(updated)
            defaults.set(data, forKey: storageKey)
            saved = updated
            message = nil
            onChange?()
        } catch {
            message = "Der Einkaufsfortschritt konnte nicht gespeichert werden."
        }
    }
}
