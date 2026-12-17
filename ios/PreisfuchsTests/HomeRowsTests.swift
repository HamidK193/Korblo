import Foundation
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Reihen der Startseite (docs/APP_ABGLEICH.md „Start: neue Reihen“, Vorlage mobile/src/lib/home-rows.ts).
@Suite("Reihen der Startseite")
struct HomeRowsTests {
    private let now = ISO8601DateFormatter().date(from: "2026-12-13T12:00:00Z")!

    @Test("Angebote: nur Aktionspreise oder Preise unter dem Normalpreis, die neuesten zuerst, höchstens zwölf")
    func offersNewestFirst() {
        let products = (0..<14).map { index in
            product("o\(index)", hoursAgo: index, offerType: "sale")
        } + [product("plain", hoursAgo: 0)]
        let offers = HomeRows.offers(products.shuffled(), now: now)
        #expect(offers.map(\.id) == (0..<12).map { "o\($0)" })
        let reducedOnly = product("reduced", hoursAgo: 1, price: 1, regular: 2)
        #expect(HomeRows.offers([reducedOnly, product("plain", hoursAgo: 0)], now: now).map(\.id) == ["reduced"])
    }

    @Test("Stark reduziert: höchster Rabatt zuerst, bei Gleichstand das neueste; ohne Normalpreis nicht dabei")
    func reducedByDiscount() {
        let half = product("half", hoursAgo: 5, price: 1, regular: 2)
        let third = product("third", hoursAgo: 1, price: 2, regular: 3)
        let halfNewer = product("halfNewer", hoursAgo: 2, price: 2, regular: 4)
        let saleWithoutRegular = product("sale", hoursAgo: 0, offerType: "sale")
        let reduced = HomeRows.reduced([third, half, saleWithoutRegular, halfNewer], now: now)
        #expect(reduced.map(\.id) == ["halfNewer", "half", "third"])
    }

    @Test("Angebotskarte zeigt das günstigste Angebot, nicht den günstigsten Normalpreis")
    func offerPrice() {
        let cheapRegular = observation("regular", retailer: "Aldi Süd", price: Decimal(string: "0.99")!, hoursAgo: 1)
        let sale = observation("sale", retailer: "Lidl", price: Decimal(string: "1.29")!, hoursAgo: 1, offerType: "sale")
        let item = GroceryProduct(id: "x", name: "X", category: "Test", packageSize: "1 Stück", symbolName: "basket",
                                  prices: [cheapRegular, sale])
        #expect(HomeRows.offerPrice(item, now: now)?.id == "sale")
    }

    // MARK: Hilfen

    private func product(_ id: String, category: String = "Test", hoursAgo: Int, price: Decimal = 1,
                         regular: Decimal? = nil, offerType: String? = nil) -> GroceryProduct {
        GroceryProduct(id: id, name: "Artikel \(id)", category: category, packageSize: "1 Stück", symbolName: "basket",
                       prices: [observation("obs-\(id)", retailer: "Lidl", price: price, hoursAgo: hoursAgo,
                                            offerType: offerType, regular: regular)])
    }

    private func observation(_ id: String, retailer: String, price: Decimal, hoursAgo: Int,
                             offerType: String? = nil, regular: Decimal? = nil) -> PriceObservation {
        PriceObservation(id: id, retailer: retailer, storeLocation: "Deutschland", price: price,
                         observedAt: now.addingTimeInterval(-Double(hoursAgo) * 3600), source: "Test",
                         sourceDetail: "", confidence: 1, offerType: offerType, regularPrice: regular)
    }
}
