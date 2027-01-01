#if DEBUG
import Foundation
import PreisfuchsData
import PreisfuchsDomain

/// Zehn Angebote für den Anzeigenplatz im UI-Test. Die normale Demo bleibt bei ihren eigenen Produkten.
struct OfferFeedPreviewPrices: PriceServicing {
    func loadCurrentPrices() async throws -> PriceSnapshot {
        let now = Date.now
        let products = (1...10).map { number in
            let price = PriceObservation(id: "test-price-\(number)",
                                         retailer: number <= 8 ? "Testmarkt Nord" : "Testmarkt Süd",
                                         storeLocation: "Demo-Standort", price: 1, observedAt: now,
                                         source: "Demo-Daten", sourceDetail: "Beispielangebot", confidence: 0.4,
                                         offerType: "sale", regularPrice: 2)
            return GroceryProduct(id: "test-offer-\(number)", name: "Testprodukt \(number)",
                                  category: "Testdaten", packageSize: "1 Stück", symbolName: "tag", prices: [price])
        }
        return PriceSnapshot(products: products, loadedAt: now, truncated: false, origin: .demo)
    }
}
#endif
