import Foundation
import PreisfuchsDomain
import Testing

@Suite("Katalogsuche")
struct CatalogSearchTests {
    @Test("Suche kombiniert Wörter, ignoriert Großschreibung und Umlaute")
    func normalizedTerms() {
        let milk = item("milk", name: "Bio Milch", category: "Molkerei")
        let vegetables = item("vegetables", name: "Gemüse", category: "Frische")
        let index = CatalogSearch(products: [milk, vegetables])
        #expect(index.products(matching: " MILCH bio ").map(\.id) == ["milk"])
        #expect(index.products(matching: "gemuse").map(\.id) == ["vegetables"])
        #expect(index.products(matching: "Milch Frische").isEmpty)
        #expect(index.products(matching: " ").count == 2)
        let branded = GroceryProduct(id: "brand", name: "Haferdrink", category: "Getränke", packageSize: "1 l", symbolName: "mug", prices: [testPrice], brandName: "Testmarke")
        #expect(CatalogSearch(products: [branded]).products(matching: "testmarke").map(\.id) == ["brand"])
    }

    @Test("Suchwörter treffen Wortanfang oder Ende zusammengesetzter Wörter, nicht die Wortmitte")
    func wholeWordParts() {
        let names = ["Afri Cola", "Coca-Cola Zero", "Colabier", "Chocolate Chips", "Bio-Rucola", "Amore Rucola",
                     "Frische Vollmilch", "Milchschokolade", "Cherrytomaten", "Mineralwasser mit Kohlensäure", "Aktivkohle"]
        let index = CatalogSearch(products: names.map { item($0, name: $0) })
        let found = { (query: String) in index.products(matching: query).map(\.id) }
        #expect(found("Cola") == ["Afri Cola", "Coca-Cola Zero", "Colabier"])
        #expect(found("coca-cola") == ["Coca-Cola Zero"])
        #expect(found("milch") == ["Frische Vollmilch", "Milchschokolade"])
        #expect(found("Tomate") == ["Cherrytomaten"])
        #expect(found("wasser") == ["Mineralwasser mit Kohlensäure"])
        // Die Sache selbst („Aktivkohle“) vor dem bloßen Wortanfang („Kohlensäure“).
        #expect(found("Kohle") == ["Aktivkohle", "Mineralwasser mit Kohlensäure"])
    }

    @Test("„Empfohlen“: die Sache selbst vor bloßem Wortanfang; ohne Preis kein Treffer")
    func wordClassRank() {
        let rank = { (query: String, name: String) in
            SearchWords.matchRank(SearchWords.split(query.lowercased()), in: SearchWords.split(name.lowercased()))
        }
        #expect(rank("milch", "H-Milch 1,5 %") == 0)
        #expect(rank("milch", "Frische Vollmilch") == 0)
        #expect(rank("milch", "Milchschokolade") == 1)
        #expect(rank("milch", "Milchreis Klassik") == 1)
        #expect(rank("banane", "Bananen") == 0)
        #expect(rank("bio milch", "Bio Vollmilch") == 0)
        #expect(rank("bio milch", "Bio Milchreis") == 1)

        let now = Date(timeIntervalSince1970: 1_797_159_600)
        let price = PriceObservation(id: "p", retailer: "Lidl", storeLocation: "Testort", price: 1,
                                     observedAt: now.addingTimeInterval(-86_400), source: "Test",
                                     sourceDetail: "Testbeobachtung", confidence: 1)
        let products = [
            item("schoko", name: "Milchschokolade", prices: [price]),
            item("reis-ohne", name: "Milchreis", prices: []),
            item("milch", name: "H-Milch 1,5 %", prices: [price]),
            item("voll-ohne", name: "Frische Vollmilch", prices: []),
        ]
        let index = CatalogSearch(products: products, now: now)
        #expect(index.products(matching: "milch").map(\.id) == ["milch", "schoko"])
    }

    @Test("Der Kategoriename ist kein Treffer: „milch“ findet nicht alles aus „Milch, Molkerei & Eier“")
    func categoryNameDoesNotMatch() {
        let dairy = "Milch, Molkerei & Eier"
        let index = CatalogSearch(products: [item("butter", name: "Markenbutter", category: dairy),
                                             item("milk", name: "Frische Vollmilch", category: dairy),
                                             item("yoghurt", name: "Joghurt mild", category: dairy)])
        #expect(index.products(matching: "milch").map(\.id) == ["milk"])
        #expect(index.products(matching: "eier").isEmpty)
        #expect(index.products(matching: "molkerei").isEmpty)
        // Die Packung zählt weiter mit („Butter 250 g“).
        let sized = GroceryProduct(id: "sized", name: "Butter", category: dairy, packageSize: "250 g",
                                   symbolName: "basket", prices: [testPrice])
        #expect(CatalogSearch(products: [sized]).products(matching: "butter 250").map(\.id) == ["sized"])
    }

    @Test("Artikel ohne gültigen Preis fehlen (Betreiberentscheidung 14.12.2026), sonst bleibt die Reihenfolge")
    func onlyPricedMatches() {
        // 13.12.2026, 12:00 Uhr in Deutschland; das abgelaufene Angebot galt bis 01.12.2026.
        let now = Date(timeIntervalSince1970: 1_797_159_600)
        let price = { (id: String, until: String?) in
            PriceObservation(id: id, retailer: "Lidl", storeLocation: "Testort", price: Decimal(string: "1.19")!,
                             observedAt: now.addingTimeInterval(-86_400), source: "Test",
                             sourceDetail: "Testbeobachtung", confidence: 1,
                             validUntil: until.flatMap { LocalDate(string: $0) })
        }
        let products = [
            item("a-none", name: "Alpenmilch", prices: []),
            item("b-priced", name: "Bio Milch", prices: [price("p1", nil)]),
            item("c-expired", name: "Frische Milch", prices: [price("p2", "2026-12-01")]),
            item("d-priced", name: "Milch 1,5 %", prices: [price("p3", "2026-12-31")]),
        ]
        let index = CatalogSearch(products: products, now: now)
        #expect(index.products(matching: "milch").map(\.id) == ["b-priced", "d-priced"])
        #expect(index.products(matching: "").map(\.id) == ["b-priced", "d-priced"])
        #expect(index.suggestions(for: "milch").map(\.id) == ["b-priced", "d-priced"])
    }

    @Test("Vorschläge sind begrenzt und enthalten nur Katalogprodukte")
    func suggestions() {
        let products = (0..<20).map { item("\($0)", name: "Milch \($0)") }
        let index = CatalogSearch(products: products)
        #expect(index.suggestions(for: "Milch").count == 6)
        #expect(index.suggestions(for: "").isEmpty)
        #expect(index.suggestions(for: "erfunden").isEmpty)
        #expect(index.suggestions(for: "Milch").map(\.id) == Array(products.prefix(6)).map(\.id))
    }

    @Test("Vorschläge aus 1000 Produkten liegen im 150-ms-Budget")
    func suggestionLatency() {
        let products = (0..<1_000).map { item("\($0)", name: "Produkt \($0)") }
        let index = CatalogSearch(products: products)
        let clock = ContinuousClock()
        let start = clock.now
        let result = index.suggestions(for: "Produkt 999")
        let elapsed = start.duration(to: clock.now)
        #expect(result.map(\.id) == ["999"])
        #expect(elapsed < .milliseconds(150))
    }
}

/// Gültiger Preis ohne Ablaufdatum: Artikel ohne Preis zeigt die Suche nicht.
private let testPrice = PriceObservation(id: "test", retailer: "Lidl", storeLocation: "Testort", price: 1,
                                         observedAt: Date(timeIntervalSince1970: 1_796_000_000), source: "Test",
                                         sourceDetail: "Testbeobachtung", confidence: 1)

private func item(_ id: String, name: String, category: String = "Lebensmittel",
                  prices: [PriceObservation] = [testPrice]) -> GroceryProduct {
    GroceryProduct(id: id, name: name, category: category, packageSize: "1 l", symbolName: "basket", prices: prices)
}
