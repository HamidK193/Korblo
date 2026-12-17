import Foundation
import PreisfuchsDomain
import Testing

@Suite("Oft gekauft, auf dem Gerät gezählt")
struct PurchaseHistoryTests {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    private func product(_ id: String, category: String = "Milch, Molkerei & Eier") -> GroceryProduct {
        GroceryProduct(id: id, name: id, category: category, packageSize: "1 l", symbolName: "cart", prices: [])
    }

    @Test("Ein Kauf zählt doppelt, Gleichstand nach letzter Nutzung, dann Kennung")
    func order() {
        var history = PurchaseHistory()
        history.recordAdded(product("a"), at: start)
        history.recordAdded(product("b"), at: start.addingTimeInterval(60))
        history.recordAdded(product("c"), at: start)
        history.recordTrip(bought: [product("c")], chainIDs: ["lidl"], at: start.addingTimeInterval(120))
        history.recordAdded(product("d"), at: start)
        history.recordAdded(product("d"), at: start)
        #expect(history.frequent().map(\.product.id) == ["c", "d", "b", "a"])
        #expect(history.frequent(limit: 2).map(\.product.id) == ["c", "d"])
        #expect(history.entries["c"]?.score == 3)
        #expect(history.chainTrips == ["lidl": 1])
    }

    @Test("Der neueste Stand des Artikels wird gemerkt")
    func keepsLatestProduct() {
        var history = PurchaseHistory()
        history.recordAdded(product("a"), at: start)
        let renamed = GroceryProduct(id: "a", name: "Neu", category: "Getränke", packageSize: "1 l",
                                     symbolName: "cart", prices: [])
        history.recordTrip(bought: [renamed], chainIDs: [], at: start)
        #expect(history.entries["a"]?.product.name == "Neu")
        #expect(history.categoryWeights == ["Getränke": 3])
    }

    @Test("Höchstens 60 Artikel, die schwächsten fallen heraus")
    func limit() {
        var history = PurchaseHistory()
        for index in 0..<(PurchaseHistory.limit + 5) {
            history.recordAdded(product(String(format: "p%03d", index)), at: start.addingTimeInterval(Double(index)))
        }
        #expect(history.entries.count == PurchaseHistory.limit)
        #expect(history.entries["p000"] == nil)
        #expect(history.entries["p064"] != nil)
    }

    private struct Offer {
        let id: String
        let category: String
        let chain: String?
    }

    @Test("Angebote für dich: Kategorie und Kette des Verlaufs zuerst, sonst unverändert")
    func personalized() {
        let offers = [
            Offer(id: "brot", category: "Brot & Backwaren", chain: "aldi"),
            Offer(id: "cola", category: "Getränke", chain: "rewe"),
            Offer(id: "joghurt", category: "Milch, Molkerei & Eier", chain: "edeka"),
            Offer(id: "wasser", category: "Getränke", chain: "lidl"),
        ]
        let order = { (history: PurchaseHistory) in
            history.personalized(offers, category: { $0.category }, chainID: { $0.chain }).map { $0.id }
        }
        #expect(order(PurchaseHistory()) == ["brot", "cola", "joghurt", "wasser"])

        var history = PurchaseHistory()
        history.recordAdded(product("saft", category: "Getränke"), at: start)
        history.recordTrip(bought: [], chainIDs: ["lidl"], at: start)
        #expect(order(history) == ["wasser", "cola", "brot", "joghurt"])
    }

    @Test("Verlauf lässt sich speichern und wieder lesen")
    func codable() throws {
        var history = PurchaseHistory()
        history.recordAdded(product("a"), at: start)
        history.recordTrip(bought: [product("a")], chainIDs: ["aldi", "aldi"], at: start)
        let data = try JSONEncoder().encode(history)
        #expect(try JSONDecoder().decode(PurchaseHistory.self, from: data) == history)
        #expect(history.chainTrips == ["aldi": 1])
    }
}
