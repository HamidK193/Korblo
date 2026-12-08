import Foundation
import PreisfuchsDomain
import Testing

/// Gleiche Regeln wie `compareOffers` in `mobile/src/lib/pricing.ts`.
@Suite("Reihenfolge der Angebote")
struct OfferSortTests {
    private let now = LocalDate(string: "2026-12-08")!.startOfDay().addingTimeInterval(20 * 60 * 60)

    // Alt mit hohem Rabatt, neu mit kleinem und neu (später am selben Tag) mit mittlerem Rabatt.
    private var products: [GroceryProduct] {
        [
            offer("old-big", day: "2026-12-01", hour: 9, price: "1.00", regular: "2.00"),       // 50 %
            offer("new-small", day: "2026-12-07", hour: 8, price: "0.90", regular: "1.00"),     // 10 %
            offer("new-medium", day: "2026-12-07", hour: 18, price: "0.80", regular: "1.00"),   // 20 %
            offer("old-medium", day: "2026-12-05", hour: 9, price: "0.80", regular: "1.00"),    // 20 %
        ]
    }

    @Test("Neueste zuerst ist der Standard; am selben Tag gewinnt der höhere Rabatt")
    func newestFirst() {
        #expect(OfferSort.allCases.first == OfferSort.newest)
        #expect(OfferSort.newest.sorted(products, now: now).map(\.id) == ["new-medium", "new-small", "old-medium", "old-big"])
    }

    @Test("Höchster Rabatt zuerst; bei gleichem Rabatt das neuere Angebot")
    func highestDiscountFirst() {
        #expect(OfferSort.discount.sorted(products, now: now).map(\.id) == ["old-big", "new-medium", "old-medium", "new-small"])
    }

    @Test("Rabatt in ganzen Prozent, ohne regulären Preis kein Rabatt")
    func discountPercent() throws {
        let deal = try #require(OfferSort.deal(for: products[0], now: now))
        #expect(OfferSort.discountPercent(deal) == 50)
        let plain = PriceObservation(id: "plain", retailer: "Lidl", storeLocation: "Testort", price: 1, observedAt: now,
                                     source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1, offerType: "sale")
        #expect(OfferSort.discountPercent(plain) == nil)
    }

    private func offer(_ id: String, day: String, hour: Double, price: String, regular: String) -> GroceryProduct {
        let observedAt = LocalDate(string: day)!.startOfDay().addingTimeInterval(hour * 60 * 60)
        return GroceryProduct(
            id: id, name: id, category: "Vorrat", packageSize: "1 kg", symbolName: "basket",
            prices: [PriceObservation(
                id: "\(id)-lidl", retailer: "Lidl", storeLocation: "Testort", price: Decimal(string: price)!,
                observedAt: observedAt, source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1,
                offerType: "sale", regularPrice: Decimal(string: regular)!
            )]
        )
    }
}
