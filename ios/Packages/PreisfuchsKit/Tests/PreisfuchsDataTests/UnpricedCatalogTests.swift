import Foundation
import PreisfuchsData
import Testing

@Suite("Katalogartikel ohne Preis")
struct UnpricedCatalogTests {
    @Test("Artikel mit Preis zuerst, sonst bleibt die Reihenfolge")
    func pricedFirst() {
        let items = [("A", false), ("B", true), ("C", false), ("D", true)]
        let names = UnpricedCatalog.pricedFirst(items) { $0.1 }.map { $0.0 }
        #expect(names == ["B", "D", "A", "C"])
    }

    @Test("Vergleichbar-Zeile nennt Typ, günstigsten Vergleichspreis und Menge")
    func comparableLine() throws {
        let water = try summary(type: "water_15l", name: "Mineralwasser still · 1,5 l", amount: 1500, unit: "ml", price: "0.19")
        let butter = try summary(type: "butter_250", name: "Butter · 250 g", amount: 250, unit: "g", price: "1.99")
        let line = try #require(UnpricedCatalog.comparable(basicType: "water_15l", summaries: [butter, water]))
        #expect(line.summary.basicType == "water_15l")
        #expect(line.text.hasPrefix("Vergleichbar: Mineralwasser still ab 0,19"))
        #expect(line.text.hasSuffix("je 1,5 l"))
        #expect(UnpricedCatalog.comparable(basicType: nil, summaries: [water]) == nil)
        #expect(UnpricedCatalog.comparable(basicType: "water_sparkling_15l", summaries: [water]) == nil)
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
