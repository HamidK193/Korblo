import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Start aus start_page")
struct StartPageTests {
    @Test("Anfrage: nur die gerundete PLZ-Mitte, Umkreis 1 bis 50 km, Märkte sortiert, leer heißt alle")
    func query() {
        let center = GeoPoint(latitude: 48.775_846, longitude: 9.182_932)
        let query = StartPageQuery(center: center, radiusKM: 10, chains: ["netto", "aldi", "lidl"])
        #expect(query.latitude == 48.78)
        #expect(query.longitude == 9.18)
        #expect(query.radiusKM == 10)
        #expect(query.chains == ["aldi", "lidl", "netto"])
        #expect(query.includeApp == false)
        #expect(StartPageQuery(center: center, radiusKM: 0.4, chains: []).chains == nil)
        #expect(StartPageQuery(center: center, radiusKM: 0.4, chains: nil).radiusKM == 1)
        #expect(StartPageQuery(center: center, radiusKM: 80, chains: nil).radiusKM == 50)
        // Gleiche gerundete Mitte: derselbe Eintrag im Zwischenspeicher.
        let nearby = StartPageQuery(center: GeoPoint(latitude: 48.7791, longitude: 9.1849), radiusKM: 10,
                                    chains: ["lidl", "netto", "aldi"])
        #expect(nearby == query)
    }

    @Test("Aufruf: POST an rpc/start_page mit p_lat, p_lon, p_radius_km, p_include_app, p_limit; ohne Märkte kein p_chains")
    func request() async throws {
        let bodies = StartBodies()
        let service = ArticleSearchService(config: try startConfig(), transport: { request in
            #expect(request.httpMethod == "POST")
            #expect(request.url?.path == "/rest/v1/rpc/start_page")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            let body = try #require(request.httpBody)
            await bodies.add(try #require(JSONSerialization.jsonObject(with: body) as? [String: Any]).mapValues { "\($0)" })
            return (try startPayload(), try startResponse(200))
        }, timeoutRetryDelay: .zero)
        let center = GeoPoint(latitude: 53.5511, longitude: 9.9937)
        let page = try await service.startPage(StartPageQuery(center: center, radiusKM: 5, chains: nil))
        #expect(page.offers.count == 2)
        _ = try await service.startPage(StartPageQuery(center: center, radiusKM: 5, chains: ["lidl"]))
        let sent = await bodies.all
        #expect(sent.count == 2)
        #expect(sent[0]["p_lat"] == "53.55")
        #expect(sent[0]["p_lon"] == "9.99")
        #expect(sent[0]["p_radius_km"] == "5")
        #expect(sent[0]["p_limit"] == "16")
        #expect(sent[0]["p_chains"] == nil)
        #expect(sent[0].keys.contains("p_include_app"))
        #expect(sent[1]["p_chains"]?.contains("lidl") == true)
    }

    @Test("Der Dienst versucht selbst nicht neu (das macht StartPageLoader), auch nicht bei 57014")
    func serviceDoesNotRetry() async throws {
        let calls = StartCalls()
        let service = ArticleSearchService(config: try startConfig(), transport: { _ in
            await calls.add()
            return (Data(#"{"code":"57014","message":"canceling statement due to statement timeout"}"#.utf8),
                    try startResponse(500))
        }, timeoutRetryDelay: .zero)
        await #expect(throws: (any Error).self) {
            _ = try await service.startPage(StartPageQuery(center: GeoPoint(latitude: 1, longitude: 1), radiusKM: 5, chains: nil))
        }
        #expect(await calls.count == 1)
    }

    @Test("Antwort lesen: Reihen, Ketten, Basics; fehlende Reihen sind leer, kaputte Einträge fallen weg")
    func decode() throws {
        let page = try decodePage(try startPayload())
        #expect(page.offers.map(\.name) == ["Butter", "Äpfel Elstar"])
        #expect(page.observed.isEmpty)
        #expect(page.reduced.map(\.name) == ["Kaffee"])
        #expect(page.categories.map(\.title) == ["Obst & Gemüse", "Molkerei"])
        #expect(page.basics.map(\.basicType) == ["butter_250"])
        #expect(page.chains.count == 4)

        let butter = try #require(page.offers.first)
        #expect(butter.articleId == UUID(uuidString: articleID(1)))
        #expect(butter.price == Decimal(string: "1.79"))
        #expect(butter.regularPrice == Decimal(string: "2.49"))
        #expect(butter.validUntil?.description == "2026-12-19")
        #expect(butter.observedAt == ISO8601DateFormatter().date(from: "2026-12-13T08:00:00Z"))
        #expect(butter.chainId == "netto")
        #expect(butter.chainName == "Netto")
        #expect(butter.imageKind == "packshot")

        let broken = #"{"chains":[{"chain_id":"lidl","nearest_km":1.2,"stores":1},{"chain_id":"x"}],"rows":{"offers":[{"name":"ohne Produkt"}]}}"#
        let partial = try decodePage(Data(broken.utf8))
        #expect(partial.chains.map(\.chainId) == ["lidl"])
        #expect(partial.offers.isEmpty)
        #expect(try decodePage(Data("{}".utf8)) == StartPage())
    }

    @Test("Reihen: je Artikel ein Preis aus der Nähe, Kennung wie bei den geladenen Preisen, Netto als Netto")
    func productRows() throws {
        let rows = try decodePage(try startPayload()).productRows
        let butter = try #require(rows.offers.first)
        #expect(butter.id == UUID(uuidString: articleID(1))?.uuidString)
        #expect(butter.name == "Butter")
        #expect(butter.packageSize == "250 g")
        #expect(butter.brandName == "Milbona")
        #expect(butter.imageURL?.absoluteString == "https://example.supabase.co/storage/v1/object/public/packshots/1-400.jpg")
        let price = try #require(butter.prices.first)
        #expect(butter.prices.count == 1)
        #expect(price.price == Decimal(string: "1.79"))
        #expect(price.regularPrice == Decimal(string: "2.49"))
        #expect(price.offerType == "sale")
        #expect(price.marketName == "Netto")
        #expect(price.observedAt == ISO8601DateFormatter().date(from: "2026-12-13T08:00:00Z"))
        #expect(butter.cheapestPrice(now: try startNow()) != nil)
        // Normalpreis nur, wenn er über dem Preis liegt; Angebotsart wie in den Apps.
        let apple = try #require(rows.offers.last)
        #expect(apple.prices.first?.regularPrice == nil)
        #expect(apple.prices.first?.offerType == "regular")
        #expect(apple.packageSize == "")
    }

    @Test("Nichts doppelt: ein Artikel nur in der ersten Reihe, ohne Bild oder Preis gar nicht")
    func nothingTwice() throws {
        let page = try decodePage(try startPayload())
        let rows = page.productRows
        let all = rows.offers + rows.observed + rows.reduced + rows.categories.flatMap(\.products)
        #expect(Set(all.map(\.id)).count == all.count)
        // „Äpfel Elstar“ steht in der Antwort auch unter „Obst & Gemüse“, „Joghurt“ hat kein Bild.
        #expect(rows.offers.map(\.name) == ["Butter", "Äpfel Elstar"])
        #expect(rows.categories.map(\.title) == ["Obst & Gemüse"])
        #expect(rows.categories.first?.products.map(\.name) == ["Bananen"])
    }

    @Test("Reihen voll: alle 16 Einträge einer Reihe bleiben (12 gezeigt, 4 Ersatz für Bilder, die nicht laden)")
    func fullRows() throws {
        let offers = (1...16).map { article(id: $0, name: "Artikel \($0)", price: 1.0 + Double($0) / 10) }
        let page = try decodePage(try JSONSerialization.data(withJSONObject: ["rows": ["offers": offers]]))
        #expect(page.productRows.offers.count == 16)
        #expect(Set(page.productRows.offers.map(\.id)).count == 16)
    }

    @Test("Märkte in deiner Nähe: nur Standardketten, die nächste zuerst")
    func nearbyChains() throws {
        let page = try decodePage(try startPayload())
        #expect(page.nearbyStandardChains == ["netto", "lidl"])
    }

    @Test("Basics-Karte: umgerechneter Preis, Marktzahl, Datum und Bild aus der Antwort")
    func basicCard() throws {
        let basic = try #require(try decodePage(try startPayload()).basics.first)
        #expect(basic.imageURL?.absoluteString == "https://example.supabase.co/storage/v1/object/public/packshots/ki/basic-butter_250-400.jpg")
        #expect(basic.figures == BasicProduct.CardFigures(price: Decimal(string: "1.69")!, marketCount: 6,
                                                         observedAt: ISO8601DateFormatter().date(from: "2026-12-12T07:00:00Z"),
                                                         isConverted: true))
        #expect(basic.summary.basicType == "butter_250")
        #expect(basic.summary.referenceLabel == "je 250 g")
        #expect(basic.summary.retailerCount == 6)
    }

    @Test("Zwischenspeicher: dieselbe Anfrage 10 Minuten lang ohne neuen Aufruf, danach oder mit force neu")
    func cache() async throws {
        let calls = StartCalls()
        let clock = StartClock()
        let loader = StartPageLoader(retryDelay: .zero, now: { clock.now }) { _ in
            await calls.add()
            return StartPage()
        }
        let query = StartPageQuery(center: GeoPoint(latitude: 48.78, longitude: 9.18), radiusKM: 5, chains: nil)
        _ = try await loader.load(query)
        clock.advance(by: 599)
        _ = try await loader.load(query)
        #expect(await calls.count == 1)
        _ = try await loader.load(StartPageQuery(center: GeoPoint(latitude: 48.78, longitude: 9.18), radiusKM: 10, chains: nil))
        #expect(await calls.count == 2)
        _ = try await loader.load(query, force: true)
        #expect(await calls.count == 3)
        clock.advance(by: 601)
        _ = try await loader.load(query)
        #expect(await calls.count == 4)
    }

    @Test("Fehler: zwei neue Versuche, dann wirft load (die App zeigt dann die alten Reihen)")
    func retries() async throws {
        let calls = StartCalls()
        let query = StartPageQuery(center: GeoPoint(latitude: 48.78, longitude: 9.18), radiusKM: 5, chains: nil)
        let failing = StartPageLoader(retryDelay: .zero) { _ in
            await calls.add()
            throw URLError(.badServerResponse)
        }
        await #expect(throws: URLError.self) { _ = try await failing.load(query) }
        #expect(await calls.count == 3)

        let flaky = StartCalls()
        let recovering = StartPageLoader(retryDelay: .zero) { _ in
            await flaky.add()
            if await flaky.count < 3 { throw URLError(.timedOut) }
            return try decodePage(try startPayload())
        }
        #expect(try await recovering.load(query).offers.count == 2)
        #expect(await flaky.count == 3)
    }
}

// MARK: Hilfen

private func articleID(_ id: Int) -> String {
    String(format: "aaaaaaaa-aaaa-4aaa-8aaa-%012ld", id)
}

private func article(id: Int, name: String, price: Double, regular: Double? = nil, offerType: String = "regular",
                     category: String = "Milch, Molkerei & Eier", image: Bool = true,
                     chainID: String = "lidl", chainName: String = "Lidl") -> [String: Any] {
    [
        "article_id": articleID(id), "product_id": "gtin_\(4_000_000 + id)", "name": name,
        "brand_name": NSNull(), "package_label": NSNull(), "category": category,
        "image_thumb_url": image ? "https://example.supabase.co/storage/v1/object/public/packshots/\(id)-400.jpg" as Any : NSNull(),
        "image_url": image ? "https://example.supabase.co/storage/v1/object/public/packshots/\(id).jpg" as Any : NSNull(),
        "image_kind": "packshot", "price": "\(price)", "regular_price": regular.map { "\($0)" } as Any? ?? NSNull(),
        "discount_percent": NSNull(), "offer_type": offerType, "requires_app": false, "app_name": NSNull(),
        "unit_price": NSNull(), "unit": NSNull(), "valid_until": NSNull(),
        "observed_at": "2026-12-11T08:00:00+00:00", "chain_id": chainID, "chain_name": chainName
    ]
}

/// Antwort wie von der RPC: Äpfel stehen doppelt (Angebote und Obst), Joghurt ohne Bild.
private func startPayload() throws -> Data {
    var butter = article(id: 1, name: "Butter", price: 1.79, regular: 2.49, offerType: "sale",
                         chainID: "netto", chainName: "Netto")
    butter["brand_name"] = "Milbona"
    butter["package_label"] = "250 g"
    butter["valid_until"] = "2026-12-19"
    butter["observed_at"] = "2026-12-13T08:00:00.000000+00:00"
    let apple = article(id: 2, name: "Äpfel Elstar", price: 2.49, regular: 2.49, offerType: "weird", category: "Obst & Gemüse")
    let coffee = article(id: 3, name: "Kaffee", price: 4.99, regular: 6.99, offerType: "sale", category: "Kaffee & Tee")
    let banana = article(id: 4, name: "Bananen", price: 1.19, category: "Obst & Gemüse")
    let yoghurt = article(id: 5, name: "Joghurt", price: 0.59, image: false)
    let basic: [String: Any] = [
        "basic_type": "butter_250", "basic_name": "Butter · 250 g", "reference_amount": 250, "reference_unit": "g",
        "thumb_url": "https://example.supabase.co/storage/v1/object/public/packshots/ki/basic-butter_250-400.jpg",
        "image_url": "https://example.supabase.co/storage/v1/object/public/packshots/ki/basic-butter_250.jpg",
        "image_kind": "ai_packshot", "comparable_price": "1.69", "price": "3.38", "package_label": "500 g",
        "converted": true, "observed_at": "2026-12-12T07:00:00+00:00", "chain_id": "lidl", "chain_name": "Lidl",
        "chain_count": 6, "position": 2
    ]
    let object: [String: Any] = [
        "generated_at": "2026-12-14T09:30:00+00:00",
        "chains": [
            ["chain_id": "rossmann", "chain_name": "Rossmann", "nearest_km": 0.2, "stores": 1],
            ["chain_id": "lidl", "chain_name": "Lidl", "nearest_km": 1.4, "stores": 2],
            ["chain_id": "netto", "chain_name": "Netto", "nearest_km": 0.7, "stores": 3],
            ["chain_id": "dm", "chain_name": "dm-drogerie markt", "nearest_km": 0.5, "stores": 1]
        ],
        "rows": [
            "offers": [butter, apple],
            "observed": [],
            "basics": [basic],
            "reduced": [coffee],
            "categories": [
                ["category": "Obst & Gemüse", "title": "Obst & Gemüse", "items": [apple, banana]],
                ["category": "Milch, Molkerei & Eier", "title": "Molkerei", "items": [yoghurt]]
            ]
        ]
    ]
    return try JSONSerialization.data(withJSONObject: object)
}

private func decodePage(_ data: Data) throws -> StartPage {
    try PriceDecoding.makeDecoder().decode(StartPage.self, from: data)
}

private func startNow() throws -> Date {
    try #require(ISO8601DateFormatter().date(from: "2026-12-14T10:00:00Z"))
}

private func startConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func startResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/rpc/start_page")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}

private actor StartCalls {
    private(set) var count = 0
    func add() { count += 1 }
}

private actor StartBodies {
    private(set) var all: [[String: String]] = []
    func add(_ body: [String: String]) { all.append(body) }
}

/// Uhr für den Zwischenspeicher-Test.
private final class StartClock: @unchecked Sendable {
    private let lock = NSLock()
    private var current = Date(timeIntervalSince1970: 1_800_000_000)

    var now: Date {
        lock.lock()
        defer { lock.unlock() }
        return current
    }

    func advance(by seconds: TimeInterval) {
        lock.lock()
        current += seconds
        lock.unlock()
    }
}
