import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Katalogartikel ohne Preis")
struct UnpricedCatalogTests {
    @Test("Artikel mit Preis zuerst, sonst bleibt die Reihenfolge")
    func pricedFirst() {
        let items = [("A", false), ("B", true), ("C", false), ("D", true)]
        let names = UnpricedCatalog.pricedFirst(items) { $0.1 }.map { $0.0 }
        #expect(names == ["B", "D", "A", "C"])
    }

    @Test("Vergleichbar-Zeile nennt Typ, günstigsten Vergleichspreis, Menge und das Datum dieser Beobachtung")
    func comparableLine() throws {
        let water = try summary(type: "water_15l", name: "Mineralwasser still · 1,5 l", amount: 1500, unit: "ml", price: "0.19")
        let butter = try summary(type: "butter_250", name: "Butter · 250 g", amount: 250, unit: "g", price: "1.99")
        let observed = Date(timeIntervalSince1970: 1_796_284_800) // 03.12.2026
        let price = try #require(Decimal(string: "0.19"))
        let lowest = ["water_15l": UnpricedCatalog.LowestOffer(price: price, observedAt: observed)]
        let line = try #require(UnpricedCatalog.comparable(basicType: "water_15l", summaries: [butter, water], lowest: lowest))
        #expect(line.summary.basicType == "water_15l")
        #expect(line.text.hasPrefix("Vergleichbar: Mineralwasser still ab 0,19"))
        #expect(line.text.hasSuffix("je 1,5 l"))
        #expect(line.observedAt == observed)
        #expect(UnpricedCatalog.comparable(basicType: nil, summaries: [water], lowest: lowest) == nil)
        #expect(UnpricedCatalog.comparable(basicType: "water_sparkling_15l", summaries: [water], lowest: lowest) == nil)
        // Ohne datierte Beobachtung kein Vergleichspreis.
        #expect(UnpricedCatalog.comparable(basicType: "water_15l", summaries: [water], lowest: [:]) == nil)
    }

    @Test("Datum kommt von der günstigsten Zeile, nicht von der neuesten; bei Gleichstand die neuere")
    func lowestOffers() throws {
        let json = #"""
        [
          {"basic_type":"water_15l","basic_name":"Mineralwasser still · 1,5 l","reference_amount":1500,"reference_unit":"ml","comparable_price":0.25,"observation_id":"11111111-1111-4111-8111-111111111111","retailer_name":"Rewe","price":0.25,"observed_at":"2026-12-08T09:00:00Z"},
          {"basic_type":"water_15l","basic_name":"Mineralwasser still · 1,5 l","reference_amount":1500,"reference_unit":"ml","comparable_price":0.19,"observation_id":"22222222-2222-4222-8222-222222222222","retailer_name":"Lidl","price":0.19,"observed_at":"2026-11-30T09:00:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.99,"observation_id":"33333333-3333-4333-8333-333333333333","retailer_name":"Aldi Süd","price":1.99,"observed_at":"2026-12-01T09:00:00Z"},
          {"basic_type":"butter_250","basic_name":"Butter · 250 g","reference_amount":250,"reference_unit":"g","comparable_price":1.99,"observation_id":"44444444-4444-4444-8444-444444444444","retailer_name":"Netto","price":1.99,"observed_at":"2026-12-04T09:00:00Z"}
        ]
        """#
        let offers = try PriceDecoding.makeDecoder().decode([BasicOffer].self, from: Data(json.utf8))
        let lowest = UnpricedCatalog.lowestOffers(offers)
        let water = try #require(lowest["water_15l"])
        let butter = try #require(lowest["butter_250"])
        #expect(water.price == Decimal(string: "0.19"))
        #expect(PriceFormatting.date(water.observedAt) == "30.11.2026")
        #expect(PriceFormatting.date(butter.observedAt) == "04.12.2026")
    }

    @Test("Katalogzeilen lesen basic_type und has_price, ältere Antworten ohne beide Felder")
    func decoding() throws {
        let json = #"""
        [
          {"article_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","product_id":"gtin_4000000000001","gtin":"4000000000001","name":"Saskia Mineralwasser still","category":"Getränke","package_size":"1,5 l","basic_type":"water_15l","has_price":false},
          {"article_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","product_id":"second","name":"Sojadrink","category":"Getränke","package_size":"1 l"}
        ]
        """#
        let entries = try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: Data(json.utf8))
        #expect(entries.first?.basicType == "water_15l")
        #expect(entries.first?.hasPrice == false)
        #expect(entries.last?.basicType == nil)
        #expect(entries.last?.hasPrice == nil)
    }
}

private func summary(type: String, name: String, amount: Int, unit: String, price: String) throws -> BasicSummary {
    let object: [String: Any] = [
        "basic_type": type, "basic_name": name, "position": 1,
        "reference_amount": amount, "reference_unit": unit,
        "offer_count": 3, "retailer_count": 2, "min_comparable_price": price
    ]
    return try PriceDecoding.makeDecoder().decode(BasicSummary.self, from: JSONSerialization.data(withJSONObject: object))
}
