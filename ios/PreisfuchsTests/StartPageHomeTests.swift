import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Start aus `start_page` (docs/START_RPC.md): mit PLZ-Mitte eine Abfrage, sonst und nach Fehlern die Reihen aus
/// allen Preisen wie bisher (Rückfall).
@Suite("Start aus start_page")
struct StartPageHomeTests {
    @Test("Mit PLZ-Mitte kommen die Reihen aus start_page; ohne Standort keine Abfrage; 10 Minuten zwischengespeichert")
    @MainActor
    func rowsFromStartPage() async throws {
        let suite = "start-page-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let page = try startPage(names: ["Butter", "Milch"])
        let service = FakeStartService(.success(page))
        let model = PriceListModel(environment: .demo, defaults: defaults, startPageService: service,
                                   startPageRetryDelay: .zero)
        await model.loadIfNeeded()

        #expect(model.startPageQuery == nil)
        await model.loadStartPage()
        #expect(model.startPage == nil)
        #expect(await service.calls == 0)

        model.setLocationCenter(GeoPoint(latitude: 48.775_8, longitude: 9.182_9), radiusKM: 10)
        let query = try #require(model.startPageQuery)
        #expect(query.latitude == 48.78)
        #expect(query.longitude == 9.18)
        #expect(query.radiusKM == 10)
        #expect(query.chains == nil)
        #expect(query.includeApp == false)
        await model.loadStartPage()
        #expect(model.startPage == page)
        let rows = HomeStartRows(model: model)
        #expect(rows.offers.map(\.name) == ["Butter", "Milch"])
        #expect(rows.offers.first?.prices.first?.marketName == "Lidl")

        await model.loadStartPage()
        #expect(await service.calls == 1)

        // „Meine Märkte“ gehören zur Anfrage.
        model.setPreferredChains(["lidl"])
        #expect(model.startPageQuery?.chains == ["lidl"])

        // Ohne Standort gilt wieder Start aus allen Preisen.
        model.setLocationCenter(nil)
        await model.loadStartPage()
        #expect(model.startPage == nil)
    }

    @Test("Rückfall: nach drei Fehlversuchen rechnet Start die Reihen wie bisher aus allen Preisen")
    @MainActor
    func fallbackAfterErrors() async throws {
        let suite = "start-page-fallback-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let service = FakeStartService(.failure(URLError(.timedOut)))
        let model = PriceListModel(environment: .demo, defaults: defaults, startPageService: service,
                                   startPageRetryDelay: .zero)
        await model.loadIfNeeded()
        #expect(!model.products.isEmpty)
        model.setLocationCenter(GeoPoint(latitude: 52.52, longitude: 13.40), radiusKM: 5)
        await model.loadStartPage()
        #expect(await service.calls == 3)
        #expect(model.startPage == nil)

        let rows = HomeStartRows(model: model)
        let offers = HomeRows.offers(model.products)
        #expect(rows.offers.map(\.id) == offers.map(\.id))
        if offers.isEmpty {
            #expect(rows.observed.map(\.id) == PriceListModel.recentlyObserved(model.products).map(\.id))
        }
        #expect(rows.categoryRows == HomeRows.categoryRows(model.products, excluding: rows.offers + rows.reduced))
    }
}

extension StartPageHomeTests {
    @Test("Alle Preise erst nach Start: 3 s nach der Antwort; ein anderer Tab holt sie sofort")
    @MainActor
    func pricesAfterStart() async throws {
        let suite = "start-page-after-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }

        let waiting = PriceListModel(environment: .demo, defaults: defaults,
                                     startPageService: FakeStartService(.success(StartPage())), startPageRetryDelay: .zero)
        waiting.setLocationCenter(GeoPoint(latitude: 48.78, longitude: 9.18), radiusKM: 5)
        await waiting.loadStartPage()
        #expect(waiting.startPage == StartPage())
        var begin = Date()
        await waiting.loadAfterStart(hasPostalCode: true)
        let waited = Date().timeIntervalSince(begin)
        #expect(waited >= 2.5 && waited < 8, "\(waited) s")
        #expect(!waiting.products.isEmpty)

        let switched = PriceListModel(environment: .demo, defaults: defaults,
                                      startPageService: FakeStartService(.success(StartPage())), startPageRetryDelay: .zero)
        switched.selectedTab = .search
        begin = Date()
        await switched.loadAfterStart(hasPostalCode: true)
        #expect(Date().timeIntervalSince(begin) < 2)
        #expect(!switched.products.isEmpty)

        // Ohne PLZ wie bisher sofort.
        let noPostalCode = PriceListModel(environment: .demo, defaults: defaults,
                                          startPageService: FakeStartService(.success(StartPage())), startPageRetryDelay: .zero)
        begin = Date()
        await noPostalCode.loadAfterStart(hasPostalCode: false)
        #expect(Date().timeIntervalSince(begin) < 2)
        #expect(!noPostalCode.products.isEmpty)
    }
}

private actor FakeStartService: StartPageServicing {
    private let result: Result<StartPage, any Error>
    private(set) var calls = 0

    init(_ result: Result<StartPage, any Error>) {
        self.result = result
    }

    func startPage(_ query: StartPageQuery) async throws -> StartPage {
        calls += 1
        return try result.get()
    }
}

private func startPage(names: [String]) throws -> StartPage {
    let items = names.enumerated().map { index, name in
        """
        {"article_id":"aaaaaaaa-aaaa-4aaa-8aaa-00000000000\(index)","product_id":"p\(index)","name":"\(name)",\
        "category":"Milch, Molkerei & Eier","image_thumb_url":"https://example.org/\(index).jpg","price":"1.29",\
        "regular_price":"1.59","offer_type":"sale","observed_at":"2026-12-13T08:00:00+00:00",\
        "chain_id":"lidl","chain_name":"Lidl"}
        """
    }
    let json = """
    {"chains":[{"chain_id":"lidl","chain_name":"Lidl","nearest_km":0.8,"stores":1}],\
    "rows":{"offers":[\(items.joined(separator: ","))]}}
    """
    return try PriceDecoding.makeDecoder().decode(StartPage.self, from: Data(json.utf8))
}
