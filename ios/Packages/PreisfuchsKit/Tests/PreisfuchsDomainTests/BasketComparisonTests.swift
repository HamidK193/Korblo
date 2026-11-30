import Foundation
import PreisfuchsDomain
import Testing

@Suite("Warenkorb-Marktvergleich")
struct BasketComparisonTests {
    private let now = LocalDate(string: "2026-11-29")!.startOfDay().addingTimeInterval(12 * 60 * 60)

    @Test("Mengen werden mit Decimal berechnet, doppelte Artikel nur einmal gezählt")
    func exactQuantityTotalsAndUniqueArticles() throws {
        let milk = product("milk", name: "Milch", prices: [price("milk", amount: "1.19")])
        let bread = product("bread", name: "Brot", prices: [price("bread", amount: "2.39")])
        let duplicate = product("milk", name: "Andere Milch", prices: [price("duplicate", amount: "99.00")])
        let result = BasketComparison.calculate(
            products: [milk, bread, duplicate], quantities: ["milk": 3, "bread": 2], now: now
        )
        let market = try #require(result.markets.first)
        #expect(market.total == Decimal(string: "8.35"))
        #expect(market.productCount == 2)
        #expect(Set(market.lines.map(\.id)) == ["milk", "bread"])
        let milkLine = try #require(market.lines.first { $0.id == "milk" })
        #expect(milkLine.quantity == 3)
        #expect(milkLine.total == Decimal(string: "3.57"))
        #expect(milkLine.product.name == "Milch")
        #expect(result.cheapestCompleteMarketIDs == ["lidl"])
    }

    @Test("Fehlende, null und negative Mengen verwenden eine Packung", arguments: [nil, 0, -2] as [Int?])
    func invalidQuantitiesUseOnePackage(quantity: Int?) throws {
        let milk = product("milk", prices: [price("milk", amount: "1.19")])
        let quantities = quantity.map { ["milk": $0] } ?? [:]
        let market = try #require(BasketComparison.calculate(products: [milk], quantities: quantities, now: now).markets.first)
        #expect(market.total == Decimal(string: "1.19"))
        #expect(market.lines.first?.quantity == 1)
    }

    @Test("Ein vollständiger Markt schlägt eine billigere Teilsumme")
    func completeMarketWinsOverPartialMarket() throws {
        let milk = product("milk", prices: [price("lidl-milk", amount: "0.10"), price("rewe-milk", amount: "1.00", retailer: "Rewe")])
        let bread = product("bread", name: "Brot", prices: [price("rewe-bread", amount: "2.00", retailer: "Rewe")])
        let result = BasketComparison.calculate(products: [milk, bread], quantities: ["milk": 2], now: now)
        #expect(result.markets.map(\.id) == ["rewe", "lidl"])
        #expect(result.cheapestCompleteMarketIDs == ["rewe"])
        let partial = try #require(result.markets.first { $0.id == "lidl" })
        #expect(partial.total == Decimal(string: "0.20"))
        #expect(partial.lines.count == 1)
        #expect(partial.productCount == 2)
        #expect(partial.missingProducts.map(\.name) == ["Brot"])
        #expect(!partial.isComplete)
    }

    @Test("Packungsmengen ändern die Rangfolge vollständiger Märkte")
    func quantitiesChangeWinningMarket() {
        let milk = product("milk", prices: [price("lidl-milk", amount: "1.00"), price("rewe-milk", amount: "2.00", retailer: "Rewe")])
        let bread = product("bread", prices: [price("lidl-bread", amount: "4.00"), price("rewe-bread", amount: "2.00", retailer: "Rewe")])
        let single = BasketComparison.calculate(products: [milk, bread], now: now)
        let bulk = BasketComparison.calculate(products: [milk, bread], quantities: ["milk": 3], now: now)
        #expect(single.cheapestCompleteMarketIDs == ["rewe"])
        #expect(bulk.cheapestCompleteMarketIDs == ["lidl"])
        #expect(bulk.markets.map(\.total) == [7, 8])
    }

    @Test("Nur Teilkörbe ergeben keinen günstigsten Markt")
    func partialMarketsHaveNoWinner() {
        let milk = product("milk", prices: [price("milk", amount: "1.00")])
        let bread = product("bread", prices: [price("bread", amount: "2.00", retailer: "Rewe")])
        let result = BasketComparison.calculate(products: [milk, bread], now: now)
        #expect(result.markets.count == 2)
        #expect(result.markets.allSatisfy { !$0.isComplete && $0.productCount == 2 })
        #expect(result.cheapestCompleteMarketIDs.isEmpty)
    }

    @Test("Leere Liste und Artikel ohne Preise ergeben keine erfundene Summe")
    func emptyAndUnpricedBasketsHaveNoMarkets() {
        let empty = BasketComparison.calculate(products: [], now: now)
        let unpriced = BasketComparison.calculate(products: [product("unknown", prices: [])], now: now)
        #expect(empty.markets.isEmpty)
        #expect(empty.cheapestCompleteMarketIDs.isEmpty)
        #expect(unpriced.markets.isEmpty)
        #expect(unpriced.cheapestCompleteMarketIDs.isEmpty)
    }

    @Test("Gleichstand vollständiger Märkte behält beide Gewinner")
    func tiedCompleteMarkets() {
        let milk = product("milk", prices: [price("lidl-milk", amount: "1.00"), price("rewe-milk", amount: "1.50", retailer: "Rewe")])
        let bread = product("bread", prices: [price("lidl-bread", amount: "2.00"), price("rewe-bread", amount: "1.50", retailer: "Rewe")])
        let result = BasketComparison.calculate(products: [milk, bread], now: now)
        #expect(result.markets.map(\.total) == [3, 3])
        #expect(result.markets.map(\.id) == ["lidl", "rewe"])
        #expect(result.cheapestCompleteMarketIDs == ["lidl", "rewe"])
    }

    @Test("Gültige neueste Beobachtung ersetzt ältere billigere Preise desselben Markts")
    func activeLatestObservation() throws {
        let milk = product("milk", prices: [
            price("old", amount: "0.50", age: 86_400),
            price("current", amount: "1.19"),
            price("expired", amount: "0.10", validUntil: LocalDate(string: "2026-11-28")),
            price("future", amount: "0.20", validFrom: LocalDate(string: "2026-11-30"))
        ])
        let market = try #require(BasketComparison.calculate(products: [milk], now: now).markets.first)
        let line = try #require(market.lines.first)
        #expect(line.observation.id == "current")
        #expect(line.observation.source == "Testquelle")
        #expect(line.observation.observedAt == now)
        #expect(market.total == Decimal(string: "1.19"))
    }

    @Test("App- und personalisierte Preise verbessern den Vergleich nicht")
    func excludesRestrictedObservations() throws {
        let milk = product("milk", prices: [
            price("public", amount: "1.19"),
            price("app-required", amount: "0.50", requiresApp: true),
            price("app-type", amount: "0.40", offerType: "app_discount"),
            price("personalized", amount: "0.30", personalized: true),
            price("restricted-only-market", amount: "0.10", retailer: "Rewe", requiresApp: true)
        ])
        let result = BasketComparison.calculate(products: [milk], now: now)
        #expect(result.markets.map(\.id) == ["lidl"])
        let market = try #require(result.markets.first)
        #expect(market.lines.first?.observation.id == "public")
        #expect(market.total == Decimal(string: "1.19"))
    }

    private func product(_ id: String, name: String? = nil, prices: [PriceObservation]) -> GroceryProduct {
        GroceryProduct(id: id, name: name ?? id, category: "Test", packageSize: "1 Stück", symbolName: "basket", prices: prices)
    }

    private func price(
        _ id: String, amount: String, retailer: String = "Lidl", age: TimeInterval = 0,
        offerType: String? = nil, requiresApp: Bool? = nil, personalized: Bool? = nil,
        validFrom: LocalDate? = nil, validUntil: LocalDate? = nil
    ) -> PriceObservation {
        PriceObservation(
            id: id, retailer: retailer, storeLocation: "Testort", price: Decimal(string: amount)!,
            observedAt: now.addingTimeInterval(-age), source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1,
            offerType: offerType, requiresApp: requiresApp, personalized: personalized,
            validFrom: validFrom, validUntil: validUntil
        )
    }
}
