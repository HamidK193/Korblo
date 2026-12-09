import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Texte an Preiskarten und „Gerade beobachtet“")
struct PriceCardTextTests {
    @Test("Am Preis steht nur das kurze Datum, nie „Stand:“ oder „Beobachtet am“")
    @MainActor
    func dateOnlyAtPrice() async throws {
        let model = PriceListModel(environment: .demo)
        await model.loadIfNeeded()
        let prices = model.products.flatMap(\.prices)
        #expect(!prices.isEmpty)
        for price in prices {
            let text = ObservedDate.text(for: price)
            #expect(!text.contains("Stand"), "\(text)")
            #expect(!text.contains("Beobachtet"), "\(text)")
            #expect(text.wholeMatch(of: #/\d{2}\.\d{2}\.\d{2}/#) != nil, "\(text)")
        }
    }

    @Test("Gerade beobachtet: neueste Beobachtung des gezeigten Preises zuerst, höchstens zwölf")
    func newestFirst() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-09T12:00:00Z"))
        let products = (0..<15).map { index in
            product("p\(index)", observedAt: now.addingTimeInterval(-Double(index) * 3600), price: Decimal(index + 1))
        }
        let recent = PriceListModel.recentlyObserved(products.shuffled(), now: now)
        #expect(recent.map(\.id) == (0..<12).map { "p\($0)" })

        // Billige Kleinstpackung mit altem Datum steht nicht mehr vorne.
        let cheapButOld = product("cheap", observedAt: now.addingTimeInterval(-20 * 86_400), price: Decimal(string: "0.19")!)
        let fresh = product("fresh", observedAt: now.addingTimeInterval(-60), price: Decimal(string: "2.49")!)
        #expect(PriceListModel.recentlyObserved([cheapButOld, fresh], now: now).map(\.id) == ["fresh", "cheap"])
    }

    private func product(_ id: String, observedAt: Date, price: Decimal) -> GroceryProduct {
        GroceryProduct(
            id: id, name: "Artikel \(id)", category: "Test", packageSize: "1 Stück", symbolName: "basket",
            prices: [PriceObservation(id: "obs-\(id)", retailer: "Lidl", storeLocation: "Deutschland", price: price,
                                      observedAt: observedAt, source: "Test", sourceDetail: "", confidence: 1)]
        )
    }
}
