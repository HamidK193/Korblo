import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Basics (Produkttypen) ohne Netzwerk")
struct BasicTypesTests {
    @Test("Übersicht lädt public_basic_summary per GET, nach Position sortiert, inklusive null-Feldern")
    func summaries() async throws {
        let payload = #"""
        [
          {"basic_type":"milk_35","basic_name":"Milch 3,5 % · 1 l","position":0,"reference_amount":1000,"reference_unit":"ml","offer_count":12,"retailer_count":5,"min_comparable_price":0.99,"newest_observed_at":"2026-12-05T09:30:00+00:00"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","position":2,"reference_amount":"250","reference_unit":"g","offer_count":"3","retailer_count":2,"min_comparable_price":"1.79","newest_observed_at":"2026-12-04T18:00:00.123456+00:00"},
          {"basic_type":"eggs_10","basic_name":"Eier Bodenhaltung · 10 Stück","position":3,"reference_amount":10,"reference_unit":"Stück","offer_count":0,"retailer_count":0,"min_comparable_price":null,"newest_observed_at":null}
        ]
        """#
        let service = ArticleSearchService(config: try basicsConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.httpBody == nil)
            #expect(request.url?.host == "example.supabase.co")
            #expect(request.url?.path == "/rest/v1/public_basic_summary")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer anon-example")
            let query = try basicsQuery(request)
            #expect(query == ["select": "*", "order": "position"])
            return (Data(payload.utf8), try basicsResponse(200))
        })
        let summaries = try await service.basicSummaries()
        #expect(summaries.map(\.id) == ["milk_35", "butter_250", "eggs_10"])

        let milk = try #require(summaries.first)
        #expect(milk.basicName == "Milch 3,5 % · 1 l")
        #expect(milk.position == 0)
        #expect(milk.referenceAmount == Decimal(1000))
        #expect(milk.referenceUnit == "ml")
        #expect(milk.referenceLabel == "je 1 l")
        #expect(milk.offerCount == 12)
        #expect(milk.retailerCount == 5)
        #expect(milk.minComparablePrice == Decimal(string: "0.99"))
        #expect(milk.newestObservedAt == ISO8601DateFormatter().date(from: "2026-12-05T09:30:00Z"))

        let butter = try #require(summaries.dropFirst().first)
        #expect(butter.position == 2)
        #expect(butter.referenceAmount == Decimal(250))
        #expect(butter.referenceLabel == "je 250 g")
        #expect(butter.offerCount == 3)
        #expect(butter.minComparablePrice == Decimal(string: "1.79"))
        #expect(butter.newestObservedAt != nil)

        let eggs = try #require(summaries.last)
        #expect(eggs.referenceLabel == "je 10 Stück")
        #expect(eggs.offerCount == 0)
        #expect(eggs.minComparablePrice == nil)
        #expect(eggs.newestObservedAt == nil)
    }

    @Test("Gespeicherte Basics werden unabhängig von aktuellen Preisen aus product_types geladen")
    func metadataWithoutPrices() async throws {
        let payload = #"""
        [
          {"id":"toilet_paper_10","name":"Toilettenpapier (je 10 Rollen)","reference_amount":"10","reference_unit":"Rollen"},
          {"id":"kitchen_towels_4","name":"Küchenrollen (je 4 Rollen)","reference_amount":4,"reference_unit":"Rollen"},
          {"id":"milk_35","name":"Milch 3,5 %","reference_amount":1,"reference_unit":"l"}
        ]
        """#
        let service = ArticleSearchService(config: try basicsConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.url?.path == "/rest/v1/product_types")
            #expect(try basicsQuery(request) == [
                "select": "id,name,reference_amount,reference_unit",
                "id": "in.(kitchen_towels_4,toilet_paper_10)",
            ])
            return (Data(payload.utf8), try basicsResponse(200))
        })
        let types = try await service.basicTypeMetadata(types: ["toilet_paper_10", "kitchen_towels_4", "x),or=(1"])
        #expect(types.map(\.id) == ["toilet_paper_10", "kitchen_towels_4"])
        #expect(types.map(\.referenceAmount) == [10, 4])
        #expect(types.allSatisfy { $0.referenceUnit == "Rollen" })
    }

    @Test("Angebote mehrerer Typen in einer Abfrage; unsichere Typ-Namen fallen weg")
    func offersForSeveralTypes() async throws {
        let payload = #"""
        [
          {"basic_type":"milk_35","basic_name":"Milch 3,5 % · 1 l","reference_amount":1000,"reference_unit":"ml","comparable_price":0.99,"observation_id":"33333333-3333-4333-8333-333333333333","retailer_name":"Lidl","price":0.99,"observed_at":"2026-12-05T09:30:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.79,"observation_id":"11111111-1111-4111-8111-111111111111","retailer_name":"Lidl","price":1.79,"observed_at":"2026-12-05T09:30:00Z"}
        ]
        """#
        let service = ArticleSearchService(config: try basicsConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.url?.path == "/rest/v1/public_basic_prices")
            let query = try basicsQuery(request)
            #expect(query == ["basic_type": "in.(milk_35,butter_250)", "order": "comparable_price", "limit": "5000"])
            return (Data(payload.utf8), try basicsResponse(200))
        })
        let offers = try await service.basicOffers(types: ["milk_35", "butter_250", "x),or=(1", ""])
        #expect(offers.map(\.basicType) == ["milk_35", "butter_250"])

        let silent = ArticleSearchService(config: try basicsConfig(), transport: { _ in
            Issue.record("Ohne Typen keine Abfrage")
            return (Data("[]".utf8), try basicsResponse(200))
        })
        #expect(try await silent.basicOffers(types: []).isEmpty)
    }

    @Test("Angebote eines Typs: Filter, Sortierung, Felder und null-Werte")
    func offers() async throws {
        let payload = #"""
        [
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","position":2,"comparable_price":1.79,"observation_id":"11111111-1111-4111-8111-111111111111","article_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","product_id":"gtin_4000000000001","product_name":"Deutsche Markenbutter","brand_name":"Testmarke","retailer_name":"Lidl","store_id":"8ac46f7e-8c33-4e34-bd3b-0f014889a3d1","price":1.79,"unit_price":7.16,"unit":"kg","package":{"original":"250 g","total":250,"unit":"g"},"observed_at":"2026-12-05T09:30:00+00:00","valid_until":"2026-12-10","offer_type":"sale","source":"Beispielquelle","source_url":"https://example.org/offer/1","location_label":"Demo-Standort","region":"Deutschland","regular_price":2.49,"requires_app":false,"app_name":null,"retailer_id":"f2c1d18e-9c24-4af9-881a-fc0da086ab31","chain_name":"Lidl"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":"250","reference_unit":"g","position":2,"comparable_price":"1.99","observation_id":"22222222-2222-4222-8222-222222222222","article_id":null,"product_id":null,"product_name":null,"brand_name":null,"retailer_name":"Rewe","store_id":null,"price":"3.98","unit_price":null,"unit":null,"package":{"original":"500 g","total":"5E+2","unit":"g"},"observed_at":"2026-12-04T18:00:00.123456+00:00","valid_until":null,"offer_type":null,"source":null,"source_url":null,"location_label":null,"region":null,"regular_price":null,"requires_app":null,"app_name":null,"retailer_id":null}
        ]
        """#
        let service = ArticleSearchService(config: try basicsConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.httpBody == nil)
            #expect(request.url?.path == "/rest/v1/public_basic_prices")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            let query = try basicsQuery(request)
            #expect(query == ["basic_type": "eq.butter_250", "order": "comparable_price"])
            return (Data(payload.utf8), try basicsResponse(200))
        })
        let offers = try await service.basicOffers(type: "butter_250")
        #expect(offers.count == 2)

        let lidl = try #require(offers.first)
        #expect(lidl.id == UUID(uuidString: "11111111-1111-4111-8111-111111111111"))
        #expect(lidl.basicType == "butter_250")
        #expect(lidl.referenceLabel == "je 250 g")
        #expect(lidl.comparablePrice == Decimal(string: "1.79"))
        #expect(lidl.price == Decimal(string: "1.79"))
        #expect(lidl.regularPrice == Decimal(string: "2.49"))
        #expect(lidl.strikethroughPrice == Decimal(string: "2.49"))
        #expect(lidl.articleId == UUID(uuidString: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"))
        #expect(lidl.productId == "gtin_4000000000001")
        #expect(lidl.displayName == "Deutsche Markenbutter")
        #expect(lidl.brandName == "Testmarke")
        #expect(lidl.retailerName == "Lidl")
        #expect(lidl.chainName == "Lidl")
        #expect(lidl.chainLabel == "Lidl")
        #expect(lidl.retailerId == UUID(uuidString: "f2c1d18e-9c24-4af9-881a-fc0da086ab31"))
        #expect(lidl.storeId == UUID(uuidString: "8ac46f7e-8c33-4e34-bd3b-0f014889a3d1"))
        #expect(lidl.unitPrice == Decimal(string: "7.16"))
        #expect(lidl.packageLabel == "250 g")
        #expect(lidl.package?.total?.value == Decimal(250))
        #expect(lidl.validUntil?.description == "2026-12-10")
        #expect(lidl.observedAt == ISO8601DateFormatter().date(from: "2026-12-05T09:30:00Z"))
        #expect(lidl.offerType == "sale")
        #expect(lidl.requiresApp == false)
        #expect(lidl.appRequirementText == nil)
        #expect(lidl.locationLabel == "Demo-Standort")

        let rewe = try #require(offers.last)
        #expect(rewe.comparablePrice == Decimal(string: "1.99"))
        #expect(rewe.price == Decimal(string: "3.98"))
        #expect(rewe.package?.total?.value == Decimal(500))
        #expect(rewe.packageLabel == "500 g")
        #expect(rewe.articleId == nil)
        #expect(rewe.productId == nil)
        #expect(rewe.productName == nil)
        #expect(rewe.displayName == "Butter · 250 g")
        #expect(rewe.brandName == nil)
        #expect(rewe.storeId == nil)
        // Ohne chain_name bleibt der Händlername.
        #expect(rewe.chainName == nil)
        #expect(rewe.chainLabel == "Rewe")
        #expect(rewe.retailerId == nil)
        #expect(rewe.unitPrice == nil)
        #expect(rewe.regularPrice == nil)
        #expect(rewe.strikethroughPrice == nil)
        #expect(rewe.validUntil == nil)
        #expect(rewe.offerType == nil)
        #expect(rewe.requiresApp == nil)
        #expect(rewe.locationLabel == nil)
    }

    @Test("HTTP-Fehler und fehlerhaftes JSON werden als Fehler gemeldet")
    func httpFailures() async throws {
        for (status, body) in [(500, "[]"), (401, "[]"), (200, "not JSON")] {
            let service = ArticleSearchService(config: try basicsConfig(), transport: { _ in
                (Data(body.utf8), try basicsResponse(status))
            })
            await #expect(throws: (any Error).self) { try await service.basicSummaries() }
            await #expect(throws: (any Error).self) { try await service.basicOffers(type: "butter_250") }
        }
    }

    @Test("Je Kette bleibt das günstigste gültige Angebot, sortiert nach Vergleichspreis")
    func cheapestPerRetailer() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let offers = [
            try basicOffer(id: 1, retailer: "Lidl", comparable: "1.99"),
            try basicOffer(id: 2, retailer: "LIDL ", comparable: "1.79"),
            try basicOffer(id: 3, retailer: "Rewe", comparable: "1.69", validUntil: "2026-12-06"),
            try basicOffer(id: 4, retailer: "Rewe", comparable: "2.19", validUntil: "2026-12-07"),
            try basicOffer(id: 5, retailer: "Aldi Süd", comparable: nil),
            try basicOffer(id: 6, retailer: "Edeka", comparable: "1.79", requiresApp: true),
            try basicOffer(id: 7, retailer: "Penny", comparable: "1.79")
        ]
        let result = BasicOffer.cheapestPerRetailer(offers, now: now)
        // Gleicher Vergleichspreis: ohne App-Bedingung zuerst, dann alphabetisch.
        #expect(result.map(\.retailerName) == ["LIDL ", "Penny", "Edeka", "Rewe", "Aldi Süd"])
        #expect(result.map(\.id) == [2, 7, 6, 4, 5].map(basicOfferID))
        let edeka = result.first(where: { $0.retailerName == "Edeka" })
        #expect(edeka?.appRequirementText == "Nur mit Händler-App")
    }

    @Test("Je chain_name ein Angebot: Netto Marken-Discount und Netto (Stavenhagen) sind eine Kette „Netto“")
    func cheapestPerChainName() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let offers = [
            try basicOffer(id: 1, retailer: "Netto Marken-Discount", chain: "Netto", comparable: "1.69"),
            try basicOffer(id: 2, retailer: "Netto (Stavenhagen)", chain: "Netto", comparable: "1.49",
                           observedAt: "2026-12-03T08:00:00Z"),
            try basicOffer(id: 3, retailer: "Lidl", chain: "Lidl", comparable: "1.79"),
            try basicOffer(id: 4, retailer: "Penny", chain: " ", comparable: "1.89")
        ]
        let result = BasicOffer.cheapestPerRetailer(offers, now: now)
        #expect(result.map(\.chainLabel) == ["Netto", "Lidl", "Penny"])
        #expect(result.map(\.id) == [2, 3, 4].map(basicOfferID))
        #expect(result.first?.observedAt == ISO8601DateFormatter().date(from: "2026-12-03T08:00:00Z"))
    }

    @Test("Bei gleichem Vergleichspreis einer Kette gewinnt die neuere Beobachtung")
    func newerObservationWins() throws {
        let older = try basicOffer(id: 1, retailer: "Netto", comparable: "1.79", observedAt: "2026-12-01T08:00:00Z")
        let newer = try basicOffer(id: 2, retailer: "Netto", comparable: "1.79", observedAt: "2026-12-05T08:00:00Z")
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        #expect(BasicOffer.cheapestPerRetailer([older, newer], now: now).map(\.id) == [basicOfferID(2)])
        #expect(BasicOffer.cheapestPerRetailer([newer, older], now: now).map(\.id) == [basicOfferID(2)])
    }

    @Test("Normalpreis wird nur durchgestrichen, wenn er über dem Preis liegt")
    func strikethroughPrice() throws {
        #expect(try basicOffer(id: 1, retailer: "Netto", comparable: "1.99", price: "1.99", regular: "1.99").strikethroughPrice == nil)
        #expect(try basicOffer(id: 2, retailer: "Netto", comparable: "1.99", price: "1.99", regular: "1.49").strikethroughPrice == nil)
        #expect(try basicOffer(id: 3, retailer: "Netto", comparable: "1.99", price: "1.99", regular: "2.29").strikethroughPrice == Decimal(string: "2.29"))
    }

    @Test("Vergleichsmenge wird deutsch und in passender Einheit beschriftet")
    func referenceLabels() {
        let cases: [(Decimal, String, String)] = [
            (250, "g", "je 250 g"), (1000, "g", "je 1 kg"), (2500, "g", "je 2,5 kg"),
            (500, "ml", "je 500 ml"), (1000, "ml", "je 1 l"), (1500, "ml", "je 1,5 l"), (10000, "ml", "je 10 l"),
            (10, "Stück", "je 10 Stück"), (1, "Stück", "je 1 Stück"), (4, "Rollen", "je 4 Rollen"),
            (20, " Waschgänge ", "je 20 Waschgänge")
        ]
        for (amount, unit, expected) in cases {
            #expect(BasicReference.label(amount: amount, unit: unit) == expected)
        }
    }
}

private func basicsConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func basicsResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/public_basic_summary")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}

private func basicsQuery(_ request: URLRequest) throws -> [String: String] {
    let url = try #require(request.url)
    let items = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
    return Dictionary(uniqueKeysWithValues: items.map { ($0.name, $0.value ?? "") })
}

private func basicOfferID(_ id: Int) -> UUID {
    UUID(uuidString: "00000000-0000-4000-8000-00000000000\(id)")!
}

private func basicOffer(id: Int, retailer: String, chain: String? = nil, comparable: String?, price: String = "1.99",
                        regular: String? = nil, validUntil: String? = nil, requiresApp: Bool? = nil,
                        observedAt: String = "2026-12-05T09:30:00Z") throws -> BasicOffer {
    let object: [String: Any] = [
        "basic_type": "butter_250", "basic_name": "Butter · 250 g",
        "reference_amount": 250, "reference_unit": "g",
        "comparable_price": comparable as Any? ?? NSNull(),
        "observation_id": basicOfferID(id).uuidString,
        "retailer_name": retailer, "chain_name": chain as Any? ?? NSNull(), "price": price,
        "regular_price": regular as Any? ?? NSNull(),
        "observed_at": observedAt,
        "valid_until": validUntil as Any? ?? NSNull(),
        "requires_app": requiresApp as Any? ?? NSNull()
    ]
    return try PriceDecoding.makeDecoder().decode(BasicOffer.self, from: JSONSerialization.data(withJSONObject: object))
}
