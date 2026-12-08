import Foundation
import PreisfuchsData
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

    @Test("Fehler blenden den Abschnitt still aus")
    @MainActor
    func failureHidesSection() async throws {
        let model = PriceListModel(environment: .demo, basicsService: FailingBasics())
        await model.loadBasicSummaries()
        #expect(model.basicSummaries.isEmpty)
        do {
            _ = try await model.loadBasicOffers(type: "butter_250")
            Issue.record("Ein Ladefehler der Angebote muss gemeldet werden")
        } catch {}
    }
}

private struct StubBasics: BasicTypesServicing {
    let summaries: [BasicSummary]
    func basicSummaries() async throws -> [BasicSummary] { summaries }
    func basicOffers(type: String) async throws -> [BasicOffer] { [] }
}

private struct FailingBasics: BasicTypesServicing {
    func basicSummaries() async throws -> [BasicSummary] { throw URLError(.notConnectedToInternet) }
    func basicOffers(type: String) async throws -> [BasicOffer] { throw URLError(.notConnectedToInternet) }
}
