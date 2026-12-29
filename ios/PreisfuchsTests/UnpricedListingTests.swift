import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Die Preissuche blendet Artikel ohne Preis aus. Die erweiterte Artikelsuche zeigt sie, und ein Scan
/// öffnet ihre Produktseite auch aus der Preissuche.
@Suite("Artikel ohne Preis")
struct UnpricedListingTests {
    private let priced = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    private let unpriced = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    private let loadedHere = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
    private let unknown = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"

    @Test("Katalog: nur Artikel mit has_price oder einem schon geladenen Preis")
    func catalogRowsOnlyPriced() throws {
        let entries = try decode([
            entry(priced, name: "Apfelsaft", hasPrice: true),
            entry(unpriced, name: "Birnensaft", hasPrice: false),
            entry(loadedHere, name: "Cola", hasPrice: false),
            entry(unknown, name: "Dattelsirup", hasPrice: nil),
        ])
        let rows = CatalogArticle.rows(entries: entries, products: [product(loadedHere)], excluding: [])
        #expect(rows.map(\.entry.name) == ["Apfelsaft", "Cola"])
        // Was schon als Treffer mit Preis darüber steht, kommt nicht doppelt.
        let below = CatalogArticle.rows(entries: entries, products: [], excluding: [UUID(uuidString: priced)!.uuidString])
        #expect(below.isEmpty)
    }

    @Test("Der ausdrücklich geöffnete Artikelkatalog behält auch Treffer ohne Preis")
    func catalogRowsIncludingUnpriced() throws {
        let entries = try decode([
            entry(unpriced, name: "Taschentücher", hasPrice: false),
            entry(priced, name: "Küchenrolle", hasPrice: true),
            entry(unknown, name: "Handtücher", hasPrice: nil),
        ])
        let rows = CatalogArticle.rows(entries: entries, products: [], excluding: [], includesUnpriced: true)
        #expect(rows.map(\.entry.name) == ["Taschentücher", "Küchenrolle", "Handtücher"])
        #expect(rows.map(\.hasPrice) == [false, true, false])
    }

    @Test("Eine leere Preissuche lädt einen echten Katalogartikel und übernimmt seine ID in den Korb")
    @MainActor
    func automaticCatalogueFallbackAddsArticleToBasket() async throws {
        let query = CatalogQuery(term: "Klopapier", category: "Drogerie & Haushalt", enabled: true, fallbackToUnpriced: true)
        let item = entry(unpriced, name: "Toilettenpapier Recycling", hasPrice: false,
                         category: "Drogerie & Haushalt", size: "10 Rollen")
        let fixture = try catalogue(pricedBody: "[]", unpricedBody: "[\(item)]")
        var requests: [Bool] = []
        let result = try await query.loadPage(after: nil, withUnpriced: false) { cursor, onlyPriced in
            requests.append(onlyPriced)
            return try await fixture.browse(term: query.term, category: query.category, after: cursor, onlyPriced: onlyPriced)
        }
        #expect(requests == [true, false])
        #expect(result.includesUnpriced)
        var displayQuery = query
        displayQuery.includesUnpriced = result.includesUnpriced
        let suite = "catalog-household-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        let row = try #require(model.catalogSearchRows(result.page.entries, query: displayQuery).first)
        #expect(row.entry.name == "Toilettenpapier Recycling")
        #expect(!row.hasPrice)
        #expect(row.id == UUID(uuidString: unpriced))
        model.toggleShopping(row.product)
        #expect(model.shoppingProducts.map(\.id) == [row.id.uuidString])
        #expect(model.shoppingProducts.first?.prices.isEmpty == true)
    }

    @Test("Ein Preistreffer und eine ausdrücklich gewählte Preissuche lösen keine weitere Abfrage aus")
    @MainActor
    func catalogueFallbackRunsOnlyForAnEmptyPriceSearch() async throws {
        let item = entry(priced, name: "Zahnpasta Sensitiv", hasPrice: true)
        let hasPrice = CatalogQuery(term: "Zahnpasta", category: nil, enabled: true, fallbackToUnpriced: true)
        let chosenPriceOnly = CatalogQuery(term: "Klopapier", category: nil, enabled: true)
        let barcode = CatalogQuery(term: "4006381333931", category: nil, enabled: true, fallbackToUnpriced: true)
        for query in [hasPrice, chosenPriceOnly, barcode] {
            let fixture = try catalogue(pricedBody: query == hasPrice ? "[\(item)]" : "[]", unpricedBody: "[\(item)]")
            var requests: [Bool] = []
            let result = try await query.loadPage(after: nil, withUnpriced: false) { cursor, onlyPriced in
                requests.append(onlyPriced)
                return try await fixture.browse(term: query.term, category: query.category, after: cursor, onlyPriced: onlyPriced)
            }
            #expect(requests == [true])
            #expect(result.page.entries.count == (query == hasPrice ? 1 : 0))
            #expect(!result.includesUnpriced)
        }
    }

    @Test("Scan: nur Artikel ohne Preis → der erste öffnet sich; mit einem Treffer mit Preis nicht")
    func scanTarget() throws {
        let onlyUnpriced = try decode([entry(unpriced, name: "Birnensaft", hasPrice: false),
                                       entry(unknown, name: "Dattelsirup", hasPrice: nil)])
        #expect(CatalogArticle.scanTarget(entries: onlyUnpriced, products: [])?.name == "Birnensaft")
        let mixed = try decode([entry(unpriced, name: "Birnensaft", hasPrice: false),
                                entry(priced, name: "Apfelsaft", hasPrice: true)])
        #expect(CatalogArticle.scanTarget(entries: mixed, products: []) == nil)
        #expect(CatalogArticle.scanTarget(entries: [], products: []) == nil)
    }

    @Test("Listen fragen den Katalog nur nach Artikeln mit Preis, nach einem Scan nach allen")
    func onlyPricedQuery() {
        #expect(CatalogQuery(term: "milch", category: nil, enabled: true).onlyPriced)
        #expect(!CatalogQuery(term: "4006381333931", category: nil, enabled: true, onlyPriced: false).onlyPriced)
    }

    @Test("Gültiger Preis: abgelaufene Angebote und leere Preise zählen nicht")
    func currentPrice() {
        let now = ISO8601DateFormatter().date(from: "2026-12-14T12:00:00Z")!
        #expect(product(priced).hasCurrentPrice(now: now))
        #expect(!product(priced, prices: []).hasCurrentPrice(now: now))
        #expect(!product(priced, validUntil: "2026-12-01").hasCurrentPrice(now: now))
    }

    // MARK: Hilfen

    private func entry(_ id: String, name: String, hasPrice: Bool?, category: String = "Getränke", size: String = "1 l") -> String {
        let flag = hasPrice.map { #","has_price":\#($0)"# } ?? ""
        return #"{"article_id":"\#(id)","product_id":"\#(id)","name":"\#(name)","category":"\#(category)","package_size":"\#(size)"\#(flag)}"#
    }

    private func decode(_ rows: [String]) throws -> [CatalogEntry] {
        try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: Data("[\(rows.joined(separator: ","))]".utf8))
    }

    private func catalogue(pricedBody: String, unpricedBody: String) throws -> ArticleSearchService {
        let config = try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
        return ArticleSearchService(config: config, transport: { request in
            let data = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
            let priced = body["only_priced"] as? Bool == true
            let url = try #require(request.url)
            let response = try #require(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil))
            return (Data((priced ? pricedBody : unpricedBody).utf8), response)
        })
    }

    private func product(_ id: String, prices: [PriceObservation]? = nil, validUntil: String? = nil) -> GroceryProduct {
        let observation = PriceObservation(id: "p-\(id)", retailer: "Lidl", storeLocation: "Testort", price: 1,
                                           observedAt: ISO8601DateFormatter().date(from: "2026-11-30T08:00:00Z")!,
                                           source: "Test", sourceDetail: "Testbeobachtung", confidence: 1,
                                           validUntil: validUntil.flatMap { LocalDate(string: $0) })
        return GroceryProduct(id: UUID(uuidString: id)!.uuidString, name: "Test", category: "Getränke",
                              packageSize: "1 l", symbolName: "basket", prices: prices ?? [observation])
    }
}
