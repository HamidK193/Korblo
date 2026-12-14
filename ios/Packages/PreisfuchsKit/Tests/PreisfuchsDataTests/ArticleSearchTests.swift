import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import Testing

@Suite("Artikelsuche ohne Netzwerk")
struct ArticleSearchTests {
    @Test("Katalogseite liefert auch Artikel ohne Preis und einen stabilen Cursor")
    func catalogPagination() async throws {
        let payload = #"""
        [
          {"article_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","product_id":"gtin_4006381333931","gtin":"4006381333931","name":"Haferdrink","category":"Getränke","package_size":"1 l","image_url":"https://example.org/front.jpg","image_license":"CC BY-SA 3.0","image_attribution":"Fotoquelle","image_source_url":"https://example.org/product/4006381333931","labels_tags":["en:organic","en:eu-organic"]},
          {"article_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","product_id":"second","name":"Haferdrink","category":"Getränke","package_size":"1 l"},
          {"article_id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","product_id":"third","name":"Sojadrink","category":"Getränke","package_size":"1 l"}
        ]
        """#
        let service = ArticleSearchService(config: try searchConfig(), transport: { request in
            #expect(request.url?.path == "/rest/v1/rpc/catalog_page")
            #expect(request.httpMethod == "POST")
            let data = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
            #expect(body["categories"] as? [String] == ["Getränke"])
            #expect(body["page_size"] as? Int == 2)
            return (Data(payload.utf8), try searchResponse(200))
        })
        let page = try await service.browse(term: "Drink", category: "Getränke", pageSize: 2)
        #expect(page.entries.count == 2)
        #expect(page.next?.name == "Haferdrink")
        #expect(page.next?.articleID == UUID(uuidString: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"))
        let first = try #require(page.entries.first).product()
        #expect(first.prices.isEmpty)
        #expect(first.category == "Getränke")
        #expect(first.imageURL?.absoluteString == "https://example.org/front.jpg")
        // Bio-Siegel aus `labels_tags` für den Filter „Bio“; ältere Antworten ohne das Feld bleiben lesbar.
        #expect(first.labels == ["en:organic", "en:eu-organic"])
        #expect(page.entries.last?.product().imageURL == nil)
        #expect(page.entries.last?.labelsTags == nil)
    }

    @Test("Listen fragen nur nach Artikeln mit Preis (only_priced); ohne Wunsch fehlt der Schlüssel")
    func onlyPricedBody() async throws {
        let bodies = RequestBodies()
        let service = ArticleSearchService(config: try searchConfig(), transport: { request in
            let data = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
            let flag = (body["only_priced"] as? Bool).map { $0 ? "true" : "false" }
            await bodies.add(flag.map { ["only_priced": $0] } ?? [:])
            return (Data("[]".utf8), try searchResponse(200))
        })
        _ = try await service.browse(term: "milch", onlyPriced: true)
        _ = try await service.browse(term: "4006381333931")
        let sent = await bodies.all
        #expect(sent.first?["only_priced"] == "true")
        #expect(sent.last?["only_priced"] == nil)
    }

    @Test("Zeitüberschreitung der Datenbank (57014): bis zu zweimal neu versuchen, andere Fehler nicht")
    func retryOnStatementTimeout() async throws {
        let timeout = Data(#"{"code":"57014","message":"canceling statement due to statement timeout"}"#.utf8)
        let calls = RequestBodies()
        let flaky = ArticleSearchService(config: try searchConfig(), transport: { _ in
            await calls.add([:])
            let early = await calls.all.count <= 2
            return try early ? (timeout, searchResponse(500)) : (Data("[]".utf8), searchResponse(200))
        }, timeoutRetryDelay: .zero)
        #expect(try await flaky.browse(term: "milch", onlyPriced: true).entries.isEmpty)
        #expect(await calls.all.count == 3)

        let tries = RequestBodies()
        let alwaysTimeout = ArticleSearchService(config: try searchConfig(), transport: { _ in
            await tries.add([:])
            return (timeout, try searchResponse(500))
        }, timeoutRetryDelay: .zero)
        await #expect(throws: URLError.self) { try await alwaysTimeout.browse(term: "milch") }
        #expect(await tries.all.count == 3)

        let other = RequestBodies()
        let failing = ArticleSearchService(config: try searchConfig(), transport: { _ in
            await other.add([:])
            return (Data(#"{"code":"PGRST202"}"#.utf8), try searchResponse(404))
        }, timeoutRetryDelay: .zero)
        await #expect(throws: URLError.self) { try await failing.browse(term: "milch") }
        #expect(await other.all.count == 1)
    }

    @Test("REST-Felder, numerische und textuelle Preise und beide ISO-Zeitformate")
    func decoding() throws {
        let json = #"""
        [
          {"article_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","product_id":"gtin_4006381333931","gtin":"4006381333931","name":"Vollmilch","brand_name":"Beispiel","best_price":1.29,"best_price_observed_at":"2026-11-29T10:20:30.123Z","offer_count":3,"image_url":"https://example.org/milk.jpg","rank":0.75},
          {"article_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","product_id":"milk","gtin":null,"name":"Milch","brand_name":null,"best_price":"0.99","best_price_observed_at":"2026-11-28T12:00:00Z","offer_count":1,"image_url":null,"rank":0.5},
          {"article_id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","product_id":"oat","gtin":null,"name":"Haferdrink","brand_name":null,"best_price":null,"best_price_observed_at":null,"offer_count":0,"image_url":null,"rank":0.25}
        ]
        """#
        let hits = try PriceDecoding.makeDecoder().decode([ArticleSearchHit].self, from: Data(json.utf8))
        #expect(hits.count == 3)
        let first = try #require(hits.first)
        #expect(first.id == UUID(uuidString: articleA))
        #expect(first.productId == "gtin_4006381333931")
        #expect(first.gtin == "4006381333931")
        #expect(first.name == "Vollmilch")
        #expect(first.brandName == "Beispiel")
        #expect(first.bestPrice == Decimal(string: "1.29"))
        #expect(first.offerCount == 3)
        #expect(first.imageUrl == "https://example.org/milk.jpg")
        #expect(first.rank == 0.75)
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        #expect(first.bestPriceObservedAt == formatter.date(from: "2026-11-29T10:20:30.123Z"))
        let second = try #require(hits.dropFirst().first)
        #expect(second.bestPrice == Decimal(string: "0.99"))
        #expect(second.bestPriceObservedAt == ISO8601DateFormatter().date(from: "2026-11-28T12:00:00Z"))
        #expect(second.brandName == nil)
        #expect(second.gtin == nil)
        let last = try #require(hits.last)
        #expect(last.bestPrice == nil)
        #expect(last.bestPriceObservedAt == nil)
        #expect(last.imageUrl == nil)
        #expect(last.offerCount == 0)
    }

    @Test("Originaleingabe wird getrimmt, aber nie auf 80 Zeichen abgeschnitten")
    func queryBoundaries() {
        let builder = ArticleSearchQuery()
        #expect(builder.build(" \nMilch\t ") == "Milch")
        #expect(builder.build("ab") == "ab")
        #expect(builder.build(String(repeating: "a", count: 80)) == String(repeating: "a", count: 80))
        #expect(builder.build(String(repeating: "a", count: 81)) == nil)
        #expect(builder.build(" a ") == nil)
        #expect(builder.build(" \n\t") == nil)
        // PostgreSQL counts Unicode scalars, including combining marks.
        #expect(builder.build(String(repeating: "e\u{301}", count: 41)) == nil)
    }

    @Test("Synonyme werden dedupliziert, mit OR verbunden und Mehrwortbegriffe gruppiert")
    func synonymQuery() {
        let builder = ArticleSearchQuery(synonymGroups: [
            ["Milch", "Vollmilch", "fettarme Milch", "MILCH"],
            ["Brot", "Brötchen"]
        ])
        #expect(builder.build(" Milch ") == #"Milch OR Vollmilch OR "fettarme Milch""#)
        #expect(builder.build("fettarme Milch") == #""fettarme Milch" OR Milch OR Vollmilch"#)
        #expect(builder.build("Saft") == "Saft")
    }

    @Test("Nur vollständige Synonyme innerhalb der 80-Zeichen-Grenze werden ergänzt")
    func synonymBudget() {
        let exact = ArticleSearchQuery(synonymGroups: [["Milch", String(repeating: "a", count: 71)]])
        let query = exact.build("Milch")
        #expect(query?.unicodeScalars.count == 80)
        #expect(query == "Milch OR " + String(repeating: "a", count: 71))
        let oversized = ArticleSearchQuery(synonymGroups: [["Milch", String(repeating: "a", count: 72), "Vollmilch"]])
        #expect(oversized.build("Milch") == "Milch OR Vollmilch")
        let original = String(repeating: "a", count: 80)
        #expect(ArticleSearchQuery(synonymGroups: [[original, "kurz"]]).build(original) == original)
    }

    @Test("RPC verwendet POST, anon-Header und genau die Vertragsfelder")
    func requestContract() async throws {
        let service = ArticleSearchService(config: try searchConfig(),
                                           queryBuilder: ArticleSearchQuery(synonymGroups: [["Milch", "Vollmilch"]]),
                                           transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/search_articles")
            #expect(request.httpMethod == "POST")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer anon-example")
            #expect(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect(Set(body.keys) == ["q", "max_results"])
            #expect(body["q"] as? String == "Milch OR Vollmilch")
            #expect(body["max_results"] as? Int == 30)
            return (Data("[]".utf8), try searchResponse(200))
        })
        #expect(try await service.search(" Milch ").isEmpty)
    }

    @Test("Ergebnislimit wird auf 1 bis 50 begrenzt", arguments: [(-10, 1), (1, 1), (30, 30), (100, 50)])
    func resultLimit(input: Int, expected: Int) async throws {
        let service = ArticleSearchService(config: try searchConfig(), transport: { request in
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect(body["max_results"] as? Int == expected)
            return (Data("[]".utf8), try searchResponse(200))
        })
        #expect(try await service.search("Milch", limit: input).isEmpty)
    }

    @Test("Ungültige Eingaben senden keine Anfrage")
    func invalidQuerySkipsTransport() async throws {
        let service = ArticleSearchService(config: try searchConfig(), transport: { _ in
            Issue.record("Transport wurde für eine ungültige Suche aufgerufen")
            throw URLError(.badServerResponse)
        })
        for query in ["", " \n", " a ", String(repeating: "a", count: 81)] {
            #expect(try await service.search(query).isEmpty)
        }
    }

    @Test("HTTP-Fehler und fehlerhaftes JSON werden nicht als Treffer behandelt")
    func httpFailures() async throws {
        for (status, body) in [(500, "[]"), (401, "[]"), (200, "not JSON")] {
            let service = ArticleSearchService(config: try searchConfig(), transport: { _ in
                (Data(body.utf8), try searchResponse(status))
            })
            await #expect(throws: (any Error).self) { try await service.search("Milch") }
        }
    }

    @Test("Produktöffnung lädt nur Beobachtungen der Artikel-UUID und übernimmt echte Herkunft")
    func productDetails() async throws {
        let fixtureURL = try #require(Bundle.module.url(forResource: "current_price_observations_page",
                                                       withExtension: "json", subdirectory: "Fixtures"))
        let fixtureData = try Data(contentsOf: fixtureURL)
        let hit = try searchHit(article: "ab5af1bb-d7e9-4e14-b591-14db9934ed24",
                                product: "gtin_4001234567890", gtin: "4001234567890")
        let service = ArticleSearchService(config: try searchConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.httpBody == nil)
            #expect(request.url?.path == "/rest/v1/current_price_observations")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            let url = try #require(request.url)
            let items = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
            let query = Dictionary(uniqueKeysWithValues: items.map { ($0.name, $0.value ?? "") })
            #expect(query == [
                "select": PriceRow.selectColumns,
                "article_id": "eq.\(hit.articleId.uuidString)",
                "order": "id", "offset": "0", "limit": "1000"
            ])
            return (fixtureData, try searchResponse(200))
        })
        let loadedProduct = try await service.loadProduct(for: hit)
        let product = try #require(loadedProduct)
        #expect(product.id == hit.articleId.uuidString)
        #expect(product.name == "H-Milch 1,5 %")
        #expect(product.brandName == "Testmarke")
        #expect(product.prices.count == 1)
        let observation = try #require(product.prices.first)
        #expect(observation.source == "Open Prices DE")
        #expect(observation.sourceDetail.contains("ODbL"))
        #expect(observation.price == Decimal(string: "0.79"))
        #expect(observation.retailer == "Lidl")
        #expect(observation.requiresApp == true)
        #expect(observation.couponActivationRequired == true)
        let expectedRow = try #require(PriceDecoding.makeDecoder().decode([PriceRow].self, from: fixtureData).first)
        #expect(observation.observedAt == expectedRow.observedAt)
    }

    @Test("Artikel ohne sichtbare Preisbeobachtungen erzeugt kein künstliches Produkt")
    func emptyProductDetails() async throws {
        let service = ArticleSearchService(config: try searchConfig(), transport: { _ in
            (Data("[]".utf8), try searchResponse(200))
        })
        let hit = try searchHit(article: articleA, product: "without-prices", gtin: nil)
        #expect(try await service.loadProduct(for: hit) == nil)
    }

    @Test("Dedupe prüft Artikel-UUID, product_id und GTIN und erhält die Rangfolge")
    func deduplication() throws {
        let first = try searchHit(article: articleA, product: "first", gtin: "111")
        let sameArticle = try searchHit(article: articleA, product: "article-alias", gtin: "222")
        let sameProduct = try searchHit(article: articleB, product: "first", gtin: "333")
        let sameGTIN = try searchHit(article: articleC, product: "other", gtin: "111")
        let independent = try searchHit(article: articleD, product: "independent", gtin: nil)
        #expect(ArticleSearchMerge.additionalHits([first, sameArticle, sameProduct, sameGTIN, independent]) == [first, independent])
        #expect(ArticleSearchMerge.additionalHits([first, independent], localArticleIDs: [articleA.uppercased()]) == [independent])
        #expect(ArticleSearchMerge.additionalHits([first, independent], localProductIDs: ["first"]) == [independent])
        #expect(ArticleSearchMerge.additionalHits([first, independent], localGTINs: ["111"]) == [independent])
    }

    @Test("Auch ein später gerankter lokaler Artikel verhindert frühere GTIN-Duplikate")
    func localAliasSeeding() throws {
        let remoteAlias = try searchHit(article: articleB, product: "remote", gtin: "111")
        let local = try searchHit(article: articleA, product: "local", gtin: "111")
        #expect(ArticleSearchMerge.additionalHits([remoteAlias, local], localArticleIDs: [articleA.uppercased()]).isEmpty)
    }

    @Test("Eine verspätete Antwort überschreibt die neuere Suche auch ohne kooperativen Abbruch nicht", .timeLimit(.minutes(1)))
    @MainActor
    func staleResponse() async throws {
        let service = ControlledArticleSearch()
        let results = ArticleSearchResults(service: service, pause: {})
        let oldHit = try searchHit(article: articleA, product: "old", gtin: nil)
        let newHit = try searchHit(article: articleB, product: "new", gtin: nil)
        let oldTask = try #require(results.update("alte Suche"))
        await service.waitUntilRequested("alte Suche")
        let newTask = try #require(results.update("neue Suche"))
        await service.waitUntilRequested("neue Suche")
        #expect(oldTask.isCancelled)
        await service.complete("neue Suche", with: [newHit])
        await newTask.value
        #expect(results.hits == [newHit])
        await service.complete("alte Suche", with: [oldHit])
        await oldTask.value
        #expect(results.hits == [newHit])
    }

    @Test("Leeren der Suche verwirft bereits laufende Antworten", .timeLimit(.minutes(1)))
    @MainActor
    func clearingSearch() async throws {
        let service = ControlledArticleSearch()
        let results = ArticleSearchResults(service: service, pause: {})
        let hit = try searchHit(article: articleA, product: "old", gtin: nil)
        let task = try #require(results.update("Milch"))
        await service.waitUntilRequested("Milch")
        #expect(results.update(" ") == nil)
        await service.complete("Milch", with: [hit])
        await task.value
        #expect(results.hits.isEmpty)
    }

    @Test("Während der Eingabepause abgebrochene Suchen erreichen den Service nicht", .timeLimit(.minutes(1)))
    @MainActor
    func cancellationDuringPause() async throws {
        let gate = ArticleSearchPauseGate()
        let results = ArticleSearchResults(service: UnexpectedArticleSearch(), pause: { await gate.pause() })
        let task = try #require(results.update("Milch"))
        await gate.waitUntilPaused()
        #expect(results.update("") == nil)
        await gate.release()
        await task.value
        #expect(results.hits.isEmpty)
    }

    @Test("Offlinefehler lassen die ergänzenden Treffer still leer")
    @MainActor
    func offlineResults() async throws {
        let results = ArticleSearchResults(service: FailingArticleSearch(), pause: {})
        let task = try #require(results.update("Milch"))
        await task.value
        #expect(results.hits.isEmpty)
        #expect(ArticleSearchResults(service: nil).update("Milch") == nil)
    }
}

private let articleA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
private let articleB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
private let articleC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
private let articleD = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"

private func searchConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func searchResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/rpc/search_articles")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}

private func searchHit(article: String, product: String, gtin: String?) throws -> ArticleSearchHit {
    let object: [String: Any] = [
        "article_id": article, "product_id": product, "gtin": gtin as Any? ?? NSNull(),
        "name": product, "brand_name": NSNull(), "best_price": NSNull(),
        "best_price_observed_at": NSNull(), "offer_count": 0, "image_url": NSNull(), "rank": 1.0
    ]
    return try PriceDecoding.makeDecoder().decode(ArticleSearchHit.self, from: JSONSerialization.data(withJSONObject: object))
}

private struct FailingArticleSearch: ArticleSearchServicing {
    func search(_ query: String, limit: Int) async throws -> [ArticleSearchHit] {
        throw URLError(.notConnectedToInternet)
    }
}

private struct UnexpectedArticleSearch: ArticleSearchServicing {
    func search(_ query: String, limit: Int) async throws -> [ArticleSearchHit] {
        Issue.record("Abgebrochene Suche wurde nach der Eingabepause noch gesendet")
        return []
    }
}

private actor ArticleSearchPauseGate {
    private var paused: CheckedContinuation<Void, Never>?
    private var observer: CheckedContinuation<Void, Never>?

    func pause() async {
        await withCheckedContinuation { continuation in
            paused = continuation
            observer?.resume()
            observer = nil
        }
    }

    func waitUntilPaused() async {
        if paused != nil { return }
        await withCheckedContinuation { continuation in observer = continuation }
    }

    func release() {
        paused?.resume()
        paused = nil
    }
}

/// Deliberately ignores task cancellation. Tests decide the exact response order.
private actor ControlledArticleSearch: ArticleSearchServicing {
    private var pending: [String: CheckedContinuation<[ArticleSearchHit], any Error>] = [:]
    private var observers: [String: [CheckedContinuation<Void, Never>]] = [:]

    func search(_ query: String, limit: Int) async throws -> [ArticleSearchHit] {
        #expect(limit == 30)
        return try await withCheckedThrowingContinuation { continuation in
            pending[query] = continuation
            for observer in observers.removeValue(forKey: query) ?? [] { observer.resume() }
        }
    }

    func waitUntilRequested(_ query: String) async {
        if pending[query] != nil { return }
        await withCheckedContinuation { continuation in
            observers[query, default: []].append(continuation)
        }
    }

    func complete(_ query: String, with hits: [ArticleSearchHit]) {
        guard let continuation = pending.removeValue(forKey: query) else {
            Issue.record("Keine wartende Suche für \(query)")
            return
        }
        continuation.resume(returning: hits)
    }
}

/// Merkt sich die gesendeten Anfragen (als Text je Schlüssel) über nebenläufige Aufrufe hinweg.
private actor RequestBodies {
    private(set) var all: [[String: String]] = []

    func add(_ body: [String: String]) {
        all.append(body)
    }
}
