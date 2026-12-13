import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Basics auf der Startseite")
struct BasicsModelTests {
    @Test("Demo-Modus ohne Supabase lädt keine Basics")
    @MainActor
    func demoHidesBasics() async {
        let model = PriceListModel(environment: .demo)
        await model.loadBasicSummaries()
        #expect(model.basicSummaries.isEmpty)
    }

    @Test("Basics erscheinen nach Position, Typen ohne Vergleichspreis fehlen")
    @MainActor
    func ordersAndFilters() async throws {
        let json = #"""
        [
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","position":2,"reference_amount":250,"reference_unit":"g","offer_count":3,"retailer_count":2,"min_comparable_price":1.79,"newest_observed_at":"2026-12-05T09:30:00Z"},
          {"basic_type":"eggs_10","basic_name":"Eier Bodenhaltung · 10 Stück","position":3,"reference_amount":10,"reference_unit":"Stück","offer_count":0,"retailer_count":0,"min_comparable_price":null,"newest_observed_at":null},
          {"basic_type":"milk_35","basic_name":"Milch 3,5 % · 1 l","position":0,"reference_amount":1000,"reference_unit":"ml","offer_count":5,"retailer_count":4,"min_comparable_price":0.99,"newest_observed_at":"2026-12-05T09:30:00Z"}
        ]
        """#
        let summaries = try PriceDecoding.makeDecoder().decode([BasicSummary].self, from: Data(json.utf8))
        let model = PriceListModel(environment: .demo, basicsService: StubBasics(summaries: summaries))
        await model.loadBasicSummaries()
        #expect(model.basicSummaries.map(\.id) == ["milk_35", "butter_250"])
    }

    @Test("Karte und Produkt-Blatt zeigen denselben Preis mit demselben Datum")
    @MainActor
    func cardMatchesProductSheet() async throws {
        let offersJSON = #"""
        [
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":0.99,"observation_id":"33333333-3333-4333-8333-333333333333","product_name":"Butter Drogerie","retailer_name":"dm-drogerie markt","price":0.99,"package":{"original":"250 g"},"observed_at":"2026-12-06T09:30:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.79,"observation_id":"11111111-1111-4111-8111-111111111111","product_name":"Deutsche Markenbutter","brand_name":"Milbona","retailer_name":"Lidl","price":1.79,"package":{"original":"250 g"},"observed_at":"2026-12-01T09:30:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.99,"observation_id":"22222222-2222-4222-8222-222222222222","product_name":"ja! Butter","retailer_name":"Rewe","price":3.98,"package":{"original":"500 g"},"observed_at":"2026-12-05T09:30:00Z"}
        ]
        """#
        let offers = try PriceDecoding.makeDecoder().decode([BasicOffer].self, from: Data(offersJSON.utf8))
        let summary = try butterSummary()
        let model = PriceListModel(environment: .demo, basicsService: StubBasics(summaries: [summary], offers: offers))
        await model.loadBasicSummaries()
        let figures = try #require(model.basicCardFigures(summary))
        let product = try await model.loadBasicProduct(summary)
        let best = try #require(product.cheapestPrice())
        #expect(figures.price == best.price)
        #expect(figures.observedAt == best.observedAt)
        #expect(figures.marketCount == product.comparisonPrices().count)
        #expect(best.retailer == "Lidl")
        #expect(best.productName == "Milbona Deutsche Markenbutter")
    }

    @Test("Fehler blenden den Abschnitt still aus")
    @MainActor
    func failureHidesSection() async throws {
        let model = PriceListModel(environment: .demo, basicsService: FailingBasics())
        await model.loadBasicSummaries()
        #expect(model.basicSummaries.isEmpty)
        do {
            _ = try await model.loadBasicProduct(try butterSummary())
            Issue.record("Ein Ladefehler der Angebote muss gemeldet werden")
        } catch {}
    }

    @Test("Ein Basic öffnet als normales Produkt und kommt wie jedes Produkt auf die Liste")
    @MainActor
    func basicBecomesListProduct() async throws {
        let offersJSON = #"""
        [
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.79,"observation_id":"11111111-1111-4111-8111-111111111111","product_name":"Deutsche Markenbutter","brand_name":"Milbona","retailer_name":"Lidl","price":1.79,"package":{"original":"250 g"},"observed_at":"2026-12-05T09:30:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.99,"observation_id":"22222222-2222-4222-8222-222222222222","product_name":"ja! Butter","retailer_name":"Rewe","price":3.98,"package":{"original":"500 g"},"observed_at":"2026-12-05T09:30:00Z"}
        ]
        """#
        let offers = try PriceDecoding.makeDecoder().decode([BasicOffer].self, from: Data(offersJSON.utf8))
        let suite = "BasicsModelTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults,
                                   basicsService: StubBasics(summaries: [], offers: offers))

        let product = try await model.loadBasicProduct(try butterSummary())
        #expect(product.id == "butter_250")
        #expect(product.name == "Butter")
        #expect(product.packageSize == "250 g")
        #expect(product.prices.map(\.retailer) == ["Lidl", "Rewe"])
        #expect(product.prices.map(\.productName) == [
            "Milbona Deutsche Markenbutter", "ja! Butter (umgerechnet auf 250 g aus 500 g für \(PriceFormatting.euro(Decimal(string: "3.98")!)))",
        ])

        model.toggleShopping(product)
        #expect(model.shoppingIDs.contains("butter_250"))
        #expect(model.shoppingProducts.map(\.id) == ["butter_250"])

        // Nach einem Neustart findet die Liste das Basic wieder.
        let reopened = PriceListModel(environment: .demo, defaults: defaults)
        #expect(reopened.shoppingProducts.map(\.id) == ["butter_250"])
        #expect(reopened.shoppingProducts.first?.prices.count == 2)
    }
}

private func butterSummary() throws -> BasicSummary {
    let json = #"""
    {"basic_type":"butter_250","basic_name":"Butter · 250 g","position":2,"reference_amount":250,"reference_unit":"g","offer_count":2,"retailer_count":2,"min_comparable_price":1.79,"newest_observed_at":"2026-12-05T09:30:00Z"}
    """#
    return try PriceDecoding.makeDecoder().decode(BasicSummary.self, from: Data(json.utf8))
}

private struct StubBasics: BasicTypesServicing {
    let summaries: [BasicSummary]
    var offers: [BasicOffer] = []
    func basicSummaries() async throws -> [BasicSummary] { summaries }
    func basicOffers(type: String) async throws -> [BasicOffer] { offers.filter { $0.basicType == type } }
}

private struct FailingBasics: BasicTypesServicing {
    func basicSummaries() async throws -> [BasicSummary] { throw URLError(.notConnectedToInternet) }
    func basicOffers(type: String) async throws -> [BasicOffer] { throw URLError(.notConnectedToInternet) }
}
