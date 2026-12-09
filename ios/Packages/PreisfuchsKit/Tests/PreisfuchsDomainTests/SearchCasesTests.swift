import Foundation
import PreisfuchsDomain
import Testing

/// Gemeinsame Fälle für Web, Android und iPhone: `data/fixtures/search-cases.json` (docs/SUCHE.md,
/// „Filter, Sortierung und Umkreis“): Bio, Eigenmarke, „Höchstens 14 Tage alt“ und „Entfernung“.
@Suite("Suche: gleiche Filter und Sortierung auf allen Geräten")
struct SearchCasesTests {
    @Test("Jeder Fall aus data/fixtures/search-cases.json")
    func sharedCases() throws {
        let file = try JSONDecoder().decode(SearchCaseFile.self, from: RepoFiles.data("data/fixtures/search-cases.json"))
        #expect(file.cases.count >= 5)
        let today = try #require(LocalDate(string: file.today), "today")
        // Mittag des Testtags in deutscher Zeit.
        let now = today.startOfDay().addingTimeInterval(12 * 60 * 60)
        for entry in file.cases {
            var filters = CatalogFilters()
            filters.organicOnly = entry.filters.bio == true
            filters.privateLabelOnly = entry.filters.privateLabel == true
            if let days = entry.filters.maxAgeDays {
                // Das iPhone bietet nur die Stufe „Höchstens 14 Tage alt“.
                #expect(days == CatalogFilters.recentMaxAgeDays, "\(entry.name)")
                filters.recentOnly = true
            }
            filters.sort = catalogSort(entry.sort)
            // Filialen im Umkreis mit Entfernung, wie NearbyStores.distances(in:) in der App; nil = kein Standort.
            let stores = entry.nearbyStores.map { list in
                StoreDistances(list.map { StoreDistance(retailer: $0.retailer, distanceKM: $0.distanceKm) })
            }
            let result = filters.apply(to: entry.items.map(product), now: now, stores: stores)
            let priced = result.filter { $0.cheapestPrice(now: now) != nil }
            #expect(priced.map(\.id) == entry.expected, "\(entry.name)")
            // Artikel ohne Preis stehen hinten.
            let firstUnpriced = result.firstIndex { $0.cheapestPrice(now: now) == nil } ?? result.count
            #expect(result[firstUnpriced...].allSatisfy { $0.cheapestPrice(now: now) == nil }, "\(entry.name)")
            for (id, price) in entry.expectedShownPrice ?? [:] {
                let shown = result.first { $0.id == id }?.cheapestPrice(now: now)
                #expect(shown?.price == cents(price), "\(entry.name): \(id)")
            }
        }
    }

    private func product(_ item: SearchCase.Item) -> GroceryProduct {
        GroceryProduct(
            id: item.id, name: item.name, category: "Vorrat", packageSize: "1 Stück", symbolName: "basket",
            prices: item.offers.enumerated().map { index, offer in
                PriceObservation(
                    id: "\(item.id)-\(index)", retailer: offer.retailer, storeLocation: "Testort",
                    price: cents(offer.price), observedAt: date(offer.observedAt),
                    source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1
                )
            },
            brandName: item.brand, brandType: item.brandType, labels: item.labels
        )
    }

    private func cents(_ value: Double) -> Decimal {
        Decimal(Int((value * 100).rounded())) / 100
    }

    /// „2026-11-25“ ist ein Kalendertag in deutscher Zeit, sonst ISO 8601 mit Zeitzone.
    private func date(_ text: String) -> Date {
        if text.count == 10, let day = LocalDate(string: text) { return day.startOfDay() }
        if let moment = ISO8601DateFormatter().date(from: text) { return moment }
        Issue.record("Unlesbares Datum: \(text)")
        return .distantPast
    }

    private func catalogSort(_ value: String?) -> CatalogSort {
        guard let value else { return .recommended }
        switch value {
        case "recommended": return .recommended
        case "price": return .price
        case "unitPrice": return .unitPrice
        case "discount": return .discount
        case "newest": return .newest
        case "distance": return .distance
        default:
            Issue.record("Unbekannte Sortierung: \(value)")
            return .recommended
        }
    }
}

private struct SearchCaseFile: Decodable {
    let today: String
    let cases: [SearchCase]
}

private struct SearchCase: Decodable {
    struct Filters: Decodable {
        let bio: Bool?
        let privateLabel: Bool?
        let maxAgeDays: Int?
    }

    struct Store: Decodable {
        let retailer: String
        let distanceKm: Double
    }

    struct Offer: Decodable {
        let retailer: String
        let price: Double
        let observedAt: String
    }

    struct Item: Decodable {
        let id: String
        let name: String
        let brand: String?
        let brandType: String?
        let labels: [String]?
        let offers: [Offer]
    }

    let name: String
    let filters: Filters
    let sort: String?
    let nearbyStores: [Store]?
    let items: [Item]
    let expected: [String]
    let expectedShownPrice: [String: Double]?
}
