import Foundation
import PreisfuchsDomain
import Testing

/// Gleiche Fälle wie `mobile/__tests__/list-plan.test.ts`; die gemeinsamen Fälle aller Plattformen
/// stehen in `data/fixtures/list-plan-cases.json` (`ListPlanCasesTests`).
@Suite("Einkaufsplan der Liste")
struct ListPlanTests {
    private let now = LocalDate(string: "2026-12-06")!.startOfDay().addingTimeInterval(12 * 60 * 60)
    private let quantities = ["a": 2, "b": 1]
    private var products: [GroceryProduct] {
        [
            product("a", [("Lidl", "1"), ("Rewe", "2"), ("Aldi Süd", "0.5")]),
            product("b", [("Lidl", "3"), ("Rewe", "0.5")]),
        ]
    }

    @Test("Günstigster Markt mit allen Artikeln gewinnt, ein billigerer unvollständiger nie")
    func cheapestCompleteMarketWins() throws {
        let plan = try makePlan()
        // Aldi ist billiger (1,00 €), hat aber b nicht.
        #expect(plan.storeIDs == ["rewe"])
        #expect(plan.total == euro("4.5"))
        #expect(plan.isComplete)
        #expect(!plan.isChosen)
        #expect(plan.mode == ListPlan.Mode.store)
        #expect(plan.completeMarkets.map(\.id) == ["rewe", "lidl"])
        #expect(plan.partialMarkets.map(\.id) == ["aldi"])
        let aldi = try #require(plan.partialMarkets.first)
        #expect(aldi.missingProducts.map(\.id) == ["b"])
        let runnerUp = try #require(plan.runnerUp)
        #expect(runnerUp.storeID == "lidl")
        #expect(runnerUp.difference == euro("0.5"))
        #expect(plan.name(of: "rewe") == "Rewe")
    }

    @Test("Ein Preis je Artikel, die Zeilensummen ergeben die Gesamtsumme")
    func lineTotalsAddUp() throws {
        let plan = try makePlan()
        let expectedStores: [String?] = ["rewe", "rewe"]
        let expectedTotals: [Decimal?] = [euro("4"), euro("0.5")]
        #expect(plan.items.map(\.id) == ["a", "b"])
        #expect(plan.items.map(\.storeID) == expectedStores)
        #expect(plan.items.map(\.lineTotal) == expectedTotals)
        #expect(plan.items.compactMap(\.lineTotal).reduce(Decimal(0), +) == plan.total)
    }

    @Test("Tipp „zwei Märkte“ erst ab 1,50 € Ersparnis; eine Aufteilung nutzt ihre Zuordnung")
    func splitTipAndSplitPlan() throws {
        let plan = try makePlan()
        // Aldi a (2 × 0,50) + Rewe b (0,50) = 1,50 € statt 4,50 €.
        let option = try #require(plan.split)
        #expect(option.total == euro("1.5"))
        #expect(option.saving == euro("3"))
        let tip = try #require(plan.splitTip)
        #expect(tip.saving >= ListPlan.splitTipMinimum)

        let split = try makePlan(.split)
        #expect(split.mode == ListPlan.Mode.split)
        #expect(split.isChosen)
        #expect(split.total == euro("1.5"))
        #expect(split.splitTip == nil)
        #expect(split.runnerUp == nil)
        // Gleich viele Artikel je Markt: zuerst die Kette weiter vorn in data/chains.json.
        #expect(split.itemsByStore.map(\.storeID) == ["aldi", "rewe"])
        #expect(split.itemsByStore.map { $0.items.map(\.id) } == [["a"], ["b"]])

        let small = [product("a", [("Lidl", "1"), ("Rewe", "1.2")]), product("b", [("Lidl", "1.2"), ("Rewe", "1")])]
        let close = try makePlan(products: small)
        let closeSplit = try #require(close.split)
        #expect(closeSplit.saving < ListPlan.splitTipMinimum)
        #expect(close.splitTip == nil)
    }

    @Test("Ein gewählter Markt bleibt; ein unbekannter fällt auf automatisch zurück")
    func chosenMarketIsKept() throws {
        let chosen = try makePlan(.store("lidl"))
        #expect(chosen.storeIDs == ["lidl"])
        #expect(chosen.isChosen)
        #expect(chosen.total == euro("5"))
        let runnerUp = try #require(chosen.runnerUp)
        #expect(runnerUp.storeID == "rewe")
        #expect(runnerUp.difference == euro("-0.5"))

        let unknown = try makePlan(.store("netto"))
        #expect(unknown.storeIDs == ["rewe"])
        #expect(!unknown.isChosen)

        // Frühere Versionen speicherten den Händlernamen als Markt.
        let legacy = try makePlan(.store("aldi sued"))
        #expect(legacy.storeIDs == ["aldi"])
        #expect(legacy.isChosen)
        #expect(legacy.name(of: "aldi") == "Aldi Süd")
    }

    @Test("Nur Standardketten, mit Standort nur die im Umkreis; „anderswo“ nur aus dieser Auswahl")
    func chainsAndRadius() throws {
        let mixed = [
            product("a", [("Globus", "0.10"), ("dm-drogerie markt", "0.20"), ("Lidl", "1"), ("Rewe", "0.9")]),
            product("b", [("Lidl", "1"), ("Aldi", "0.10")]),
        ]
        let all = try makePlan(products: mixed)
        #expect((all.completeMarkets + all.partialMarkets).map(\.id) == ["lidl", "rewe"])
        #expect(all.storeIDs == ["lidl"])

        let nearby = try #require(ListPlan.make(products: mixed, choice: .store("lidl"), chains: ["rewe"], now: now))
        #expect(nearby.storeIDs == ["rewe"])
        #expect(!nearby.isChosen)
        #expect(nearby.items[1].elsewhere == nil)
        #expect(nearby.partialTotalLabel == "Teilsumme (1 von 2 Artikeln)")
    }

    @Test("Ein gewählter unvollständiger Markt nennt, was fehlt, und zeigt den Preis anderswo")
    func chosenIncompleteMarket() throws {
        let plan = try makePlan(.store("aldi"))
        #expect(!plan.isComplete)
        #expect(plan.missingProducts.map(\.id) == ["b"])
        #expect(plan.items[1].storeID == nil)
        let elsewhere = try #require(plan.items[1].elsewhere)
        #expect(elsewhere.normalizedRetailer == "rewe")
        #expect(elsewhere.price == euro("0.5"))
        #expect(plan.coverageText == "1 von 2 · für B fehlt ein Preis")
        #expect(plan.runnerUp == nil)
    }

    @Test("Ohne vollständigen Markt zeigt der automatische Plan die Kombination mit größerer Abdeckung")
    func automaticCombinationWithoutCompleteMarket() throws {
        let sparse = [product("a", [("Lidl", "1")]), product("b", [("Rewe", "1")]), product("c", [("Rewe", "1")])]
        let plan = try makePlan(products: sparse)
        #expect(plan.storeIDs == ["rewe", "lidl"])
        #expect(plan.coverageText == "Alle 3 Artikel")
        #expect(!plan.isChosen)
        #expect(plan.splitTip == nil)
        #expect(plan.runnerUp == nil)
        let one = try makePlan(.singleStore, products: sparse)
        #expect(one.storeIDs == ["rewe"])
        #expect(one.coverageText == "2 von 3 · für A fehlt ein Preis")
        #expect(ListPlan.make(products: [], now: now) == nil)
        let full = try makePlan()
        #expect(full.coverageText == "Alle 2 Artikel")
    }

    @Test("Preis je Artikel gruppiert nur zugeordnete Produkte und lässt fehlende Preise offen")
    func cheapestItemsWithoutPriceRemainUnassigned() throws {
        let products = [
            product("beer", [("Kaufland", "13.99")]),
            product("apples", [("Rewe", "1.89")]),
            product("rolls", [("Netto", "1.49")]),
            product("unknown", [])
        ]
        let plan = try makePlan(.cheapestPerItem, products: products)
        #expect(plan.totalCents == 1737)
        #expect(plan.isChosen)
        #expect(plan.headline == "Auf 3 Läden aufgeteilt")
        #expect(plan.itemsByStore.flatMap(\.items).count == 3)
        #expect(plan.missingProducts.map(\.id) == ["unknown"])
        #expect(plan.partialTotalLabel == "Teilsumme (3 von 4 Artikeln)")
    }

    @Test("Doppelte Artikel zählen einmal, ungültige Mengen als eine Packung, Artikel ohne Preis bleiben sichtbar")
    func duplicatesQuantitiesAndUnpriced() throws {
        let milk = product("milk", [("Lidl", "1.19")])
        let duplicate = product("milk", [("Lidl", "9.99")])
        let unknown = product("unknown", [])
        let plan = try #require(ListPlan.make(products: [milk, duplicate, unknown], quantities: ["milk": 0], now: now))
        #expect(plan.items.map(\.id) == ["milk", "unknown"])
        #expect(plan.items[0].quantity == 1)
        #expect(plan.total == euro("1.19"))
        #expect(plan.items[1].elsewhere == nil)
        #expect(plan.coverageText == "1 von 2 · für UNKNOWN fehlt ein Preis")
        let first = try #require(plan.itemsByStore.first)
        #expect(first.items.map(\.id) == ["milk", "unknown"])
    }

    @Test("Ohne Markt mit allen Artikeln: „Die meisten Artikel bei …“ und „Teilsumme“ statt „Am günstigsten“")
    func incompleteCoverageIsNotCheapest() throws {
        let complete = try makePlan()
        #expect(complete.headline == "Am günstigsten")
        #expect(complete.partialTotalLabel == nil)

        // Netto führt nur 1 von 3 Artikeln, die anderen Märkte gar keinen.
        let partial = try makePlan(products: [
            product("a", [("Netto Marken-Discount", "1.29")]),
            product("b", []),
            product("c", [])
        ])
        #expect(!partial.isComplete)
        #expect(partial.storeIDs == ["netto"])
        #expect(partial.headline == "Die meisten Artikel bei")
        #expect(partial.partialTotalLabel == "Teilsumme (1 von 3 Artikeln)")

        #expect(try makePlan(.split).headline == "Auf zwei Märkte aufgeteilt")
        #expect(try makePlan(.store("lidl")).headline == "Dein gewählter Markt")
    }

    @Test("Drei Märkte nur mit Plus (Regel 6a); ohne Plus bleibt der Plan, nur der Hinweis nennt die Ersparnis")
    func threeMarketsOnlyWithPlus() throws {
        let spread = [
            product("a", [("Lidl", "0.79"), ("Rewe", "1.59"), ("Edeka", "1.49")]),
            product("b", [("Lidl", "2.79"), ("Rewe", "0.89"), ("Edeka", "2.49")]),
            product("c", [("Lidl", "3.49"), ("Rewe", "3.59"), ("Edeka", "1.79")]),
            product("d", [("Lidl", "1.09"), ("Rewe", "1.99"), ("Edeka", "1.79")]),
        ]
        let counts = ["a": 2, "b": 1, "c": 1, "d": 1]
        // Ohne Plus (Standard): eine gespeicherte Wahl „drei Märkte“ rechnet automatisch.
        let free = try #require(ListPlan.make(products: spread, quantities: counts, choice: .splitThree, now: now))
        #expect(free.mode == ListPlan.Mode.store)
        #expect(free.storeIDs == ["lidl"])
        #expect(free.three == nil)
        #expect(free.threeTeaserCents == 160)
        #expect(free.splitTip != nil)

        let plus = try #require(ListPlan.make(
            products: spread, quantities: counts, choice: .splitThree, now: now, allowThreeMarkets: true
        ))
        #expect(plus.mode == ListPlan.Mode.split)
        #expect(plus.headline == "Auf drei Märkte aufgeteilt")
        #expect(plus.itemsByStore.map(\.storeID) == ["lidl", "rewe", "edeka"])
        #expect(plus.totalCents == 535)
        #expect(plus.threeTeaserCents == nil)
    }

    @Test("Kurzes Datum am Preis")
    func shortDate() {
        #expect(PriceFormatting.shortDate(now) == "06.12.26")
    }

    private func makePlan(_ choice: ListPlanChoice = .auto, products: [GroceryProduct]? = nil) throws -> ListPlan {
        try #require(ListPlan.make(products: products ?? self.products, quantities: quantities, choice: choice, now: now))
    }

    private func euro(_ value: String) -> Decimal { Decimal(string: value)! }

    private func product(_ id: String, _ prices: [(String, String)]) -> GroceryProduct {
        GroceryProduct(
            id: id, name: id.uppercased(), category: "Vorrat", packageSize: "1 kg", symbolName: "basket",
            prices: prices.map { retailer, amount in
                PriceObservation(
                    id: "\(id)-\(retailer)", retailer: retailer, storeLocation: "Testort", price: euro(amount),
                    observedAt: now, source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1
                )
            }
        )
    }
}
