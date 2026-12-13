import Foundation
import PreisfuchsDomain

/// Reihen der Startseite (docs/APP_ABGLEICH.md „Start: neue Reihen, nur Karten mit Bild, kurzer Fußbereich“;
/// Vorlagen `mobile/src/lib/home-rows.ts` und `web/src/homeRows.ts`). Reine Regeln ohne Ansicht: Welche Artikel
/// in welcher Reihenfolge stehen. Ob ein Bild wirklich lädt, prüft die Ansicht (`HomeImageGate`).
enum HomeRows {
    /// Je Reihe höchstens 12 Karten.
    static let limit = 12

    /// Kategorie-Reihen in dieser Reihenfolge; „Alle“ öffnet die Kategorie.
    static let categoryRowSpecs: [(title: String, category: String)] = [
        ("Obst & Gemüse", "Obst & Gemüse"),
        ("Molkerei", "Milch, Molkerei & Eier"),
        ("Fleisch & Wurst", "Fleisch, Wurst & Fisch"),
        ("Getränke", "Getränke"),
    ]

    struct CategoryRow: Identifiable, Equatable {
        let title: String
        let category: String
        let products: [GroceryProduct]
        var id: String { category }
    }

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

    /// Die vier Kategorie-Reihen: erst Angebote der Kategorie, dann übrige Preise, je die neuesten zuerst.
    /// Artikel aus `above` (Angebote, „Stark reduziert“) und aus Kategorie-Reihen darüber kommen nicht doppelt;
    /// leere Reihen fallen weg.
    static func categoryRows(_ products: [GroceryProduct], excluding above: [GroceryProduct],
                             now: Date = .now) -> [CategoryRow] {
        var excluded = Set(above.map(\.id))
        return categoryRowSpecs.compactMap { row in
            let candidates = products.filter { $0.category == row.category && !excluded.contains($0.id) }
            let offers = cheapest(candidates, now: now, where: isOffer).sorted(by: newestFirst)
            let offered = Set(offers.map(\.product.id))
            let rest = cheapest(candidates.filter { !offered.contains($0.id) }, now: now) { _ in true }
                .sorted(by: newestFirst)
            let items = Array((offers + rest).prefix(limit).map(\.product))
            excluded.formUnion(items.map(\.id))
            return items.isEmpty ? nil : CategoryRow(title: row.title, category: row.category, products: items)
        }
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
