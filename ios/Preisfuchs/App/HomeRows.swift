import Foundation
import PreisfuchsDomain

/// Angebotsreihen der Startseite (docs/UX_V3_EINFACH.md „Start“: „Angebote für dich“ aus Angeboten und starken
/// Rabatten; Vorlagen `mobile/src/lib/home-rows.ts` und `web/src/homeRows.ts`). Reine Regeln ohne Ansicht: Welche Artikel
/// in welcher Reihenfolge stehen. Ob ein Bild wirklich lädt, prüft die Ansicht (`HomeImageGate`).
enum HomeRows {
    /// Je Reihe höchstens 12 Karten.
    static let limit = 12

    /// Angebot: Aktionspreis oder Preis unter dem Normalpreis.
    static func isOffer(_ observation: PriceObservation) -> Bool {
        observation.offerType == "sale" || (OfferSort.discountPercent(observation) ?? 0) > 0
    }

    /// Preis, den eine Angebotskarte zeigt: das günstigste gültige Angebot.
    static func offerPrice(_ product: GroceryProduct, now: Date = .now) -> PriceObservation? {
        product.comparisonPrices(now: now).first(where: isOffer)
    }

    /// „Angebote in deiner Nähe“: je Produkt das günstigste Angebot, die neuesten zuerst.
    static func offers(_ products: [GroceryProduct], now: Date = .now, limit: Int = limit) -> [GroceryProduct] {
        Array(cheapest(products, now: now, where: isOffer).sorted(by: newestFirst).prefix(limit).map(\.product))
    }

    /// „Stark reduziert“: Angebote mit Normalpreis, höchster Rabatt zuerst, bei Gleichstand das neueste.
    static func reduced(_ products: [GroceryProduct], now: Date = .now, limit: Int = limit) -> [GroceryProduct] {
        let discount = { (item: Item) in OfferSort.discountPercent(item.price) ?? 0 }
        return Array(cheapest(products, now: now) { (OfferSort.discountPercent($0) ?? 0) > 0 }
            .sorted { discount($0) != discount($1) ? discount($0) > discount($1) : newestFirst($0, $1) }
            .prefix(limit).map(\.product))
    }

    // MARK: Hilfen

    private struct Item {
        let product: GroceryProduct
        let price: PriceObservation
    }

    /// Je Produkt der günstigste gültige Vergleichspreis, der `match` erfüllt; Produkte ohne solchen fallen weg.
    private static func cheapest(_ products: [GroceryProduct], now: Date,
                                 where match: (PriceObservation) -> Bool) -> [Item] {
        products.compactMap { product in
            product.comparisonPrices(now: now).first(where: match).map { Item(product: product, price: $0) }
        }
    }

    /// Neueste Beobachtung zuerst, dann der niedrigere Preis, dann die ID (feste Reihenfolge).
    private static func newestFirst(_ left: Item, _ right: Item) -> Bool {
        if left.price.observedAt != right.price.observedAt { return left.price.observedAt > right.price.observedAt }
        if left.price.price != right.price.price { return left.price.price < right.price.price }
        return left.product.id < right.product.id
    }
}
