import Foundation
import PreisfuchsDomain
import Testing

@Suite("Suchfilter und stabile Sortierung")
struct CatalogFilterTests {
    private let now = Date(timeIntervalSince1970: 1_795_824_000)

    @Test("Sortierungen nach Preisdaten haben einen stabilen ID-Tiebreak",
          arguments: CatalogSort.allCases.filter { $0 != .recommended && $0 != .distance })
    func stableSort(sort: CatalogSort) {
        let products = [product("b"), product("a"), product("c", price: 2)]
        var filters = CatalogFilters()
        filters.sort = sort
        let forward = filters.apply(to: products, now: now).map(\.id)
        #expect(forward == ["a", "b", "c"])
        #expect(filters.apply(to: Array(products.reversed()), now: now).map(\.id) == forward)
    }

    @Test("Gleiche Namen wie Web und Android, „Empfohlen“ als Standard")
    func names() {
        #expect(CatalogSort.allCases.map(\.rawValue) == ["Empfohlen", "Preis", "Grundpreis", "Rabatt", "Neueste", "Entfernung"])
        #expect(CatalogFilters().sort == .recommended)
        // „Entfernung“ nur mit Filialen im Umkreis, dann als letzte Wahl.
        #expect(CatalogSort.options(hasStores: false).map(\.rawValue) == ["Empfohlen", "Preis", "Grundpreis", "Rabatt", "Neueste"])
        #expect(CatalogSort.options(hasStores: true) == CatalogSort.allCases)
    }

    @Test("„Entfernung“: ohne Filialen im Umkreis wie „Empfohlen“; gleich weit: günstiger zuerst")
    func distanceTies() {
        var filters = CatalogFilters()
        filters.sort = .distance
        let products = [product("b", price: 2), product("a"), product("c")]
        #expect(filters.apply(to: products, now: now).map(\.id) == ["b", "a", "c"])
        #expect(filters.apply(to: products, now: now, stores: StoreDistances([])).map(\.id) == ["b", "a", "c"])
        // Alle bei derselben Lidl-Filiale: günstigerer Preis zuerst, sonst die Reihenfolge von „Empfohlen“.
        let lidl = StoreDistances([StoreDistance(retailer: "Lidl", distanceKM: 1)])
        #expect(filters.apply(to: products, now: now, stores: lidl).map(\.id) == ["a", "c", "b"])
    }

    @Test("Bio-Siegel aus den Produktdaten zählt auch ohne das Wort „Bio“")
    func organicSeal() {
        var filters = CatalogFilters()
        filters.organicOnly = true
        let seal = GroceryProduct(id: "seal", name: "Vollmilch", category: "Molkerei", packageSize: "1 l",
                                  symbolName: "mug", prices: product("seal").prices, labels: ["en:organic"])
        let other = GroceryProduct(id: "other", name: "Vollmilch", category: "Molkerei", packageSize: "1 l",
                                   symbolName: "mug", prices: product("other").prices, labels: ["en:vegetarian"])
        #expect(CatalogFilters.isOrganic(seal))
        #expect(!CatalogFilters.isOrganic(other))
        let result = filters.apply(to: [other, seal], now: now)
        #expect(result.map(\.id) == ["seal"])
        #expect(result.first?.labels == ["en:organic"])
    }

    @Test("„Höchstens 14 Tage alt“: ältere Preise fallen vor der Wahl des gezeigten Preises weg")
    func recentBeforeCheapest() {
        var filters = CatalogFilters()
        filters.recentOnly = true
        // Netto Marken-Discount (alt, günstiger) und Netto (Stavenhagen) (neu) sind eine Kette „Netto“.
        let old = now.addingTimeInterval(-20 * 86_400)
        let netto = GroceryProduct(id: "netto", name: "Kaffee", category: "Vorrat", packageSize: "500 g", symbolName: "basket", prices: [
            observation("old", retailer: "Netto Marken-Discount", price: Decimal(string: "0.5")!, observedAt: old),
            observation("new", retailer: "Netto (Stavenhagen)", price: Decimal(string: "0.9")!, observedAt: now),
        ])
        let stale = product("stale", observedAt: old)
        let result = filters.apply(to: [stale, netto], now: now)
        #expect(result.map(\.id) == ["netto"])
        #expect(result.first?.cheapestPrice(now: now)?.price == Decimal(string: "0.9")!)
        // Der älteste noch zählende Tag beginnt um Mitternacht deutscher Zeit, 14 Kalendertage vor heute.
        let cutoff = CatalogFilters.recentCutoff(now: now)
        #expect(PriceFormatting.date(cutoff) == PriceFormatting.date(now.addingTimeInterval(-14 * 86_400)))
        #expect(PriceFormatting.date(cutoff.addingTimeInterval(-1)) == PriceFormatting.date(now.addingTimeInterval(-15 * 86_400)))
    }

    @Test("„Empfohlen“ behält die Reihenfolge der Suche")
    func recommendedKeepsOrder() {
        var filters = CatalogFilters()
        filters.offersOnly = true
        let products = [product("b", offerType: "sale"), product("a", offerType: "sale"), product("c", offerType: "sale")]
        #expect(filters.apply(to: products, now: now).map(\.id) == ["b", "a", "c"])
    }

    @Test("„Rabatt“ nach Streichpreis, „Neueste“ nach Beobachtungsdatum des gezeigten Preises")
    func discountAndNewest() {
        var filters = CatalogFilters()
        filters.sort = .discount
        let products = [
            product("plain"),
            product("small", price: Decimal(string: "0.9")!, regularPrice: 1),
            product("big", price: Decimal(string: "0.5")!, regularPrice: 1),
        ]
        #expect(filters.apply(to: products, now: now).map(\.id) == ["big", "small", "plain"])
        filters.sort = .newest
        let dated = [
            product("old", observedAt: now.addingTimeInterval(-3 * 86_400)),
            product("new", observedAt: now),
            product("mid", observedAt: now.addingTimeInterval(-86_400)),
        ]
        #expect(filters.apply(to: dated, now: now).map(\.id) == ["new", "mid", "old"])
    }

    @Test("Bio nur als ganzes Wort in Name oder Marke")
    func organicWord() {
        #expect(CatalogFilters.hasBioWord("Bio-Milch 3,8 %"))
        #expect(CatalogFilters.hasBioWord("Joghurt mild (bio)"))
        #expect(!CatalogFilters.hasBioWord("Biotin Kapseln"))
        #expect(!CatalogFilters.hasBioWord("Biomilch"))
        #expect(!CatalogFilters.hasBioWord("Bioäpfel"))
        var filters = CatalogFilters()
        filters.organicOnly = true
        let branded = product("brand", name: "Vollmilch", brandName: "REWE Bio")
        #expect(filters.apply(to: [branded, product("plain", name: "Vollmilch")], now: now).map(\.id) == ["brand"])
    }

    @Test("Nur Angebote: markierte Aktion oder Streichpreis")
    func offers() {
        var filters = CatalogFilters()
        filters.offersOnly = true
        let products = [
            product("sale", offerType: "sale"),
            product("strike", price: 1, regularPrice: Decimal(string: "1.5")!),
            product("regular", offerType: "regular"),
            product("none"),
        ]
        #expect(filters.apply(to: products, now: now).map(\.id) == ["sale", "strike"])
    }

    @Test("Marktfilter entfernt fremde Preiszeilen und ändert Anzahl")
    func markets() {
        var filters = CatalogFilters()
        filters.retailers = ["lidl"]
        let products = [product("a"), product("b", retailer: "Rewe")]
        let result = filters.apply(to: products, now: now)
        #expect(result.map(\.id) == ["a"])
        #expect(result.flatMap(\.prices).allSatisfy { $0.normalizedRetailer == "lidl" })
    }

    @Test("Bio, Eigenmarken und Angebote brauchen explizite Quelldaten")
    func explicitMetadata() {
        let plain = product("plain")
        let bio = product("bio", name: "Bio Milch", brandType: "private_label", offerType: "sale")
        var filters = CatalogFilters()
        filters.organicOnly = true
        filters.privateLabelOnly = true
        filters.offersOnly = true
        #expect(filters.apply(to: [plain, bio], now: now).map(\.id) == ["bio"])
        #expect(filters.apply(to: [product("notbio", name: "Biotin")], now: now).isEmpty)
    }

    @Test("Fehlende Grundpreise stehen hinten, Einheiten bleiben getrennt")
    func units() {
        var filters = CatalogFilters()
        filters.sort = .unitPrice
        #expect(filters.apply(to: [product("none", unitPrice: nil), product("l", unit: "l"), product("kg", unit: "kg")], now: now).map(\.id) == ["kg", "l", "none"])
    }

    @Test("Grundpreis: die größte Einheitengruppe zuerst, wie im Web")
    func largestUnitGroupFirst() {
        var filters = CatalogFilters()
        filters.sort = .unitPrice
        let products = [
            product("flour", unitPrice: Decimal(string: "0.89")!, unit: "kg"),
            product("cola", unitPrice: Decimal(string: "1.03")!, unit: "l"),
            product("water", unitPrice: Decimal(string: "0.19")!, unit: "l"),
        ]
        #expect(filters.apply(to: products, now: now).map(\.id) == ["water", "cola", "flour"])
    }

    private func observation(_ id: String, retailer: String, price: Decimal, observedAt: Date) -> PriceObservation {
        PriceObservation(id: id, retailer: retailer, storeLocation: "Testort", price: price, observedAt: observedAt,
                         source: "Test", sourceDetail: "Testbeobachtung", confidence: 1)
    }

    private func product(_ id: String, name: String = "Milch", price: Decimal = 1,
                         retailer: String = "Lidl", brandName: String? = nil, brandType: String? = nil,
                         offerType: String? = nil, regularPrice: Decimal? = nil, observedAt: Date? = nil,
                         unitPrice: Decimal? = 1, unit: String = "l") -> GroceryProduct {
        GroceryProduct(id: id, name: name, category: "Molkerei", packageSize: "1 l", symbolName: "mug", prices: [
            PriceObservation(id: id, retailer: retailer, storeLocation: "Testort", price: price,
                             unitPrice: unitPrice, unit: unit, observedAt: observedAt ?? now, source: "Test",
                             sourceDetail: "Testbeobachtung", confidence: 1, offerType: offerType,
                             regularPrice: regularPrice)
        ], brandName: brandName, brandType: brandType)
    }
}
