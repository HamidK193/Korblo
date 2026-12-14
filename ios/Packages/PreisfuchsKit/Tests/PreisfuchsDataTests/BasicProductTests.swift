import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Basics als normale Produkte")
struct BasicProductTests {
    @Test("Typname ohne Mengenangabe und ohne Klammerzusatz")
    func typeNames() {
        let cases: [(String, String)] = [
            ("Butter · 250 g", "Butter"),
            ("Quark · 500 g", "Quark"),
            ("Milch 3,5 % · 1 l", "Milch 3,5 %"),
            ("Bananen (je kg)", "Bananen"),
            ("Nudeln Hartweizen (Spaghetti o. ä.) · 500 g", "Nudeln Hartweizen"),
            ("Eier Bodenhaltung · 10 Stück", "Eier Bodenhaltung"),
            ("Gurke", "Gurke"),
            ("(nur Klammer)", "(nur Klammer)")
        ]
        for (basicName, expected) in cases {
            #expect(BasicProduct.typeName(basicName) == expected)
        }
    }

    @Test("Kategorie je Typ, unbekannte Typen unter Sonstiges")
    func categories() {
        #expect(BasicProduct.category(for: "quark_500") == "Milch, Molkerei & Eier")
        #expect(BasicProduct.category(for: "bananas_1kg") == "Obst & Gemüse")
        #expect(BasicProduct.category(for: "cat_food_400") == "Tierfutter")
        #expect(BasicProduct.category(for: "pasta_500") == "Kochen & Backen")
        #expect(BasicProduct.category(for: "unbekannt_1") == "Sonstiges")
    }

    @Test("Nur Basics: Suchwörter im Typnamen, optional eine Kategorie")
    func searchMatches() {
        #expect(BasicProduct.matches(basicType: "water_15l", basicName: "Mineralwasser still · 1,5 l", term: ""))
        #expect(BasicProduct.matches(basicType: "water_15l", basicName: "Mineralwasser still · 1,5 l", term: "wasser STILL"))
        #expect(!BasicProduct.matches(basicType: "water_15l", basicName: "Mineralwasser still · 1,5 l", term: "Kohlensäure"))
        #expect(BasicProduct.matches(basicType: "water_sparkling_15l", basicName: "Mineralwasser mit Kohlensäure · 1,5 l",
                                     term: "kohlensäure", category: "Getränke"))
        #expect(!BasicProduct.matches(basicType: "water_15l", basicName: "Mineralwasser still · 1,5 l", term: "",
                                      category: "Käse"))
        #expect(BasicProduct.matches(basicType: "cola_1l", basicName: "Cola · 1 l", term: "cola"))
        #expect(!BasicProduct.matches(basicType: "chocolate", basicName: "Schokolade Chocolate · 100 g", term: "cola"))
        #expect(BasicProduct.category(for: "shampoo_300") == "Drogerie & Haushalt")
    }

    @Test("Bildkennzeichen führt zurück zum Typ; echte Bild-URLs sind kein Basic")
    func imageMarker() {
        let url = BasicProduct.imageURL(for: "butter_250")
        #expect(url != nil)
        #expect(BasicProduct.basicType(fromImageURL: url) == "butter_250")
        #expect(BasicProduct.basicType(fromImageURL: URL(string: "https://images.openfoodfacts.org/thumb.jpg")) == nil)
        #expect(BasicProduct.basicType(fromImageURL: nil) == nil)
    }

    @Test("Nur Standard-Supermarktketten zählen")
    func chains() {
        let cases: [(String, String?)] = [
            ("Lidl", "lidl"), ("LIDL ", "lidl"), ("ALDI SÜD", "aldi"), ("Aldi Sued", "aldi"),
            ("Aldi Nord", "aldi_nord"), ("REWE", "rewe"), ("E center", "edeka"), ("EDEKA Muster", "edeka"),
            ("Kaufland", "kaufland"), ("Penny", "penny"), ("Netto Marken-Discount", "netto"),
            ("Norma", "norma"), ("Netto", "netto"), ("Netto (Stavenhagen)", "netto"), ("Aldi", nil),
            ("dm-drogerie markt", nil), ("Feinkost Müller", nil)
        ]
        for (retailer, expected) in cases {
            #expect(BasicProduct.chainID(for: retailer) == expected, "\(retailer)")
        }
    }

    @Test("Ohne chain_name: Netto je Händler ein Angebot (Umkreis je Händler); im Vergleich und auf der Karte einmal")
    func nettoCompanies() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let summary = try decodeSummary()
        let offers = [
            try offer(1, retailer: "Netto (Stavenhagen)", comparable: "1.49", price: "1.49", product: "Butter Hund", pack: "250 g"),
            try offer(2, retailer: "Netto Marken-Discount", comparable: "1.69", price: "1.69", product: "Butter MD", pack: "250 g"),
            try offer(3, retailer: "Netto Marken-Discount", comparable: "1.89", price: "1.89", product: "Butter MD teuer", pack: "250 g"),
            try offer(4, retailer: "Lidl", comparable: "1.79", price: "1.79", product: "Milbona Butter", pack: "250 g")
        ]
        let product = BasicProduct.product(summary: summary, offers: offers, now: now)
        #expect(product.prices.map(\.id) == [1, 2, 4].map(observationID))
        #expect(product.comparisonPrices(now: now).map(\.id) == [1, 4].map(observationID))
        let figures = try #require(BasicProduct.cardFigures(summary: summary, product: product, now: now))
        #expect(figures.marketCount == 2)
        #expect(figures.price == Decimal(string: "1.49"))
        // Nur Netto Marken-Discount in der Nähe: dessen Angebot statt des günstigeren von Netto (Stavenhagen).
        let nearDiscount = NearbyStores.scoped(product, to: Chains.nearbyKeys(forStores: ["Netto Marken-Discount", "Lidl"]))
        #expect(nearDiscount.comparisonPrices(now: now).map(\.id) == [2, 4].map(observationID))
    }

    @Test("Mit chain_name: jede Kette einmal mit ihrem günstigsten Preis und dessen Datum, Netto nicht doppelt")
    func chainNames() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let summary = try decodeSummary()
        let offers = [
            try offer(1, retailer: "Netto (Stavenhagen)", chain: "Netto", comparable: "1.49", price: "1.49",
                      product: "Butter Hund", pack: "250 g", observedAt: "2026-12-04T08:00:00Z"),
            try offer(2, retailer: "Netto Marken-Discount", chain: "Netto", comparable: "1.69", price: "1.69",
                      product: "Butter MD", pack: "250 g", observedAt: "2026-12-06T08:00:00Z"),
            try offer(3, retailer: "Lidl", chain: "Lidl", comparable: "1.79", price: "1.79", product: "Milbona Butter", pack: "250 g"),
            try offer(4, retailer: "Lidl", chain: "Lidl", comparable: "1.89", price: "1.89", product: "Butter teuer", pack: "250 g"),
            try offer(5, retailer: "ALDI SÜD", chain: "Aldi Süd", comparable: "1.99", price: "3.98", product: "Butter", pack: "500 g"),
            // Unbekannter Kettenname: Rückfall auf den Händlernamen.
            try offer(6, retailer: "Rewe", chain: "Genossenschaft West", comparable: "2.09", price: "2.09", pack: "250 g")
        ]
        let product = BasicProduct.product(summary: summary, offers: offers, now: now)
        // Je Netto-Händler ein Angebot für den Umkreis, sonst je Kette eins.
        #expect(product.prices.map(\.id) == [1, 2, 3, 5, 6].map(observationID))
        let prices = product.comparisonPrices(now: now)
        #expect(prices.map(\.id) == [1, 3, 5, 6].map(observationID))
        #expect(prices.map(\.marketName) == ["Netto", "Lidl", "Aldi Süd", "Rewe"])
        let netto = try #require(prices.first)
        #expect(netto.price == Decimal(string: "1.49"))
        #expect(netto.observedAt == ISO8601DateFormatter().date(from: "2026-12-04T08:00:00Z"))
        let figures = try #require(BasicProduct.cardFigures(summary: summary, product: product, now: now))
        #expect(figures.marketCount == 4)
        #expect(figures.observedAt == netto.observedAt)
        // Nur Netto Marken-Discount in der Nähe: dessen Angebot, Netto weiter einmal.
        let near = NearbyStores.scoped(product, to: Chains.nearbyKeys(forStores: ["Netto Marken-Discount"]))
        #expect(near.comparisonPrices(now: now).map(\.id) == [observationID(2)])
    }

    @Test("Händlername nur „Netto“: der Händler kommt aus retailer_id, sonst zählt jede Netto-Filiale")
    func nettoRetailerID() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let summary = try decodeSummary()
        let offers = [
            try offer(1, retailer: "Netto", chain: "Netto", retailerID: "netto_dansk", comparable: "1.49", price: "1.49", pack: "250 g"),
            try offer(2, retailer: "Netto", chain: "Netto", comparable: "1.69", price: "1.69", pack: "250 g")
        ]
        let product = BasicProduct.product(summary: summary, offers: offers, now: now)
        #expect(product.prices.map(\.retailer) == ["Netto (Stavenhagen)", "Netto"])
        #expect(product.comparisonPrices(now: now).map(\.marketName) == ["Netto"])
        let near = NearbyStores.scoped(product, to: Chains.nearbyKeys(forStores: ["Netto Marken-Discount"]))
        #expect(near.comparisonPrices(now: now).map(\.id) == [observationID(2)])
    }

    @Test("Kettennamen der Basics (chain_name) gleich den Namen der Ketten-Tabelle")
    func chainNamesMatchTable() {
        for name in ["Lidl", "Netto", "Rewe", "Edeka", "Aldi Nord", "Aldi Süd", "Kaufland", "Penny"] {
            #expect(Chains.chain(forRetailer: name)?.name == name, "\(name)")
        }
    }

    @Test("Typ wird Produkt mit Name, Menge, Kategorie, Bild und einem Preis je Kette")
    func mapsSummaryToProduct() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let summary = try decodeSummary()
        let offers = [
            try offer(1, retailer: "Lidl", comparable: "1.79", price: "1.79", regular: "2.49",
                      product: "Deutsche Markenbutter", brand: "Milbona", pack: "250 g", offerType: "sale"),
            try offer(2, retailer: "Lidl", comparable: "1.99", price: "1.99", product: "Butter teuer", pack: "250 g"),
            try offer(3, retailer: "Rewe", comparable: "1.99", price: "3.98", regular: "4.58",
                      product: "ja! Butter", brand: "ja!", pack: "500 g"),
            try offer(4, retailer: "Edeka", comparable: "1.49", price: "1.49", product: "Butter App", requiresApp: true),
            try offer(5, retailer: "Edeka", comparable: "1.89", price: "1.89", product: "Gut & Günstig Butter", pack: "250 g"),
            try offer(6, retailer: "Penny", comparable: "1.59", price: "1.59", product: "Penny App-Butter", requiresApp: true),
            try offer(7, retailer: "dm-drogerie markt", comparable: "1.29", price: "1.29", product: "Butter dm"),
            try offer(8, retailer: "Kaufland", comparable: nil, price: "2.19", product: "Butter ohne Vergleich"),
            try offer(9, retailer: "Norma", comparable: "1.19", price: "1.19", product: "Butter abgelaufen", validUntil: "2026-12-06"),
            try offer(10, retailer: "Lidl", comparable: "0.99", price: "0.99", product: "Anderer Typ", type: "quark_500")
        ]

        let product = BasicProduct.product(summary: summary, offers: offers, now: now)
        #expect(product.id == "butter_250")
        #expect(product.name == "Butter")
        #expect(product.packageSize == "250 g")
        #expect(product.category == "Milch, Molkerei & Eier")
        #expect(BasicProduct.basicType(of: product) == "butter_250")
        #expect(BasicProduct.isBasic(product))

        // Je Kette ein Preis; App-Preise nur, wenn die Kette nichts anderes hat.
        #expect(product.prices.map(\.retailer) == ["Penny", "Lidl", "Edeka", "Rewe"])
        #expect(product.prices.map(\.id) == [6, 1, 5, 3].map(observationID))
        // Wie bei jedem Produkt bleiben App-Preise im Vergleich standardmäßig außen vor.
        #expect(product.comparisonPrices(now: now).map(\.retailer) == ["Lidl", "Edeka", "Rewe"])

        let lidl = try #require(product.prices.first(where: { $0.retailer == "Lidl" }))
        #expect(lidl.price == Decimal(string: "1.79"))
        #expect(lidl.regularPrice == Decimal(string: "2.49"))
        #expect(lidl.productName == "Milbona Deutsche Markenbutter")
        #expect(lidl.offerType == "sale")
        #expect(lidl.storeLocation == "Deutschland")

        // Andere Packung: Preis für die Referenzmenge, der Artikel nennt seine Packung.
        let rewe = try #require(product.prices.first(where: { $0.retailer == "Rewe" }))
        #expect(rewe.price == Decimal(string: "1.99"))
        #expect(rewe.regularPrice == Decimal(string: "2.29"))
        #expect(rewe.productName == "ja! Butter (umgerechnet auf 250 g aus 500 g für \(PriceFormatting.euro(Decimal(string: "3.98")!)))")
        // Am umgerechneten Preis steht „umgerechnet auf 250 g“, am Preis der gleichen Packung nichts davon.
        #expect(rewe.convertedTo == "250 g")
        #expect(lidl.convertedTo == nil)
        #expect(BasicProduct.priceNote(reference: "250 g", converted: true) == "umgerechnet auf 250 g")
        #expect(BasicProduct.priceNote(reference: "je 250 g", converted: false) == "je 250 g")

        let penny = try #require(product.prices.first(where: { $0.retailer == "Penny" }))
        #expect(penny.requiresApp == true)
        #expect(penny.isAppDiscount)
    }

    @Test("Basics-Karte: Preis, Marktzahl und Datum aus demselben Angebot wie im Produkt-Blatt")
    func cardFiguresMatchProduct() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let summary = try decodeSummary()
        let offers = [
            // Günstigstes Angebot überhaupt, aber keine Standardkette: zählt weder für Preis noch Marktzahl.
            try offer(1, retailer: "dm-drogerie markt", comparable: "0.99", price: "0.99", product: "Butter dm",
                      observedAt: "2026-12-06T08:00:00Z"),
            try offer(2, retailer: "Lidl", comparable: "1.79", price: "1.79", product: "Markenbutter", pack: "250 g",
                      observedAt: "2026-12-01T08:00:00Z"),
            // Neueste Beobachtung, aber teurer: ihr Datum gehört nicht an den Preis von Lidl.
            try offer(3, retailer: "Rewe", comparable: "1.99", price: "3.98", product: "ja! Butter", pack: "500 g",
                      observedAt: "2026-12-06T09:00:00Z")
        ]
        let product = BasicProduct.product(summary: summary, offers: offers, now: now)
        let figures = try #require(BasicProduct.cardFigures(summary: summary, product: product, now: now))
        let best = try #require(product.cheapestPrice(now: now))
        #expect(figures.price == best.price)
        #expect(figures.price == Decimal(string: "1.79"))
        #expect(figures.observedAt == best.observedAt)
        #expect(figures.observedAt == ISO8601DateFormatter().date(from: "2026-12-01T08:00:00Z"))
        #expect(figures.marketCount == 2)

        // Ohne geladene Angebote: Werte der Übersicht; Angebote ohne Standardkette: keine Karte.
        let fallback = try #require(BasicProduct.cardFigures(summary: summary, product: nil, now: now))
        #expect(fallback.price == summary.minComparablePrice)
        #expect(fallback.marketCount == summary.retailerCount)
        let onlyOthers = BasicProduct.product(summary: summary, offers: [offers[0]], now: now)
        #expect(BasicProduct.cardFigures(summary: summary, product: onlyOthers, now: now) == nil)
    }

    @Test("Ohne passende Angebote bleibt das Produkt ohne Preise")
    func emptyOffers() throws {
        let product = BasicProduct.product(summary: try decodeSummary(), offers: [])
        #expect(product.prices.isEmpty)
        #expect(product.name == "Butter")
        #expect(BasicProduct.isBasic(product))
    }

    @Test("Gespeicherte Basics behalten Kennzeichen und Artikelnamen; alte Daten ohne Artikelnamen bleiben lesbar")
    func codableRoundTrip() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-07T10:00:00Z"))
        let lidl = try offer(1, retailer: "Lidl", comparable: "1.79", price: "1.79", product: "Markenbutter",
                             brand: "Milbona", pack: "250 g")
        let product = BasicProduct.product(summary: try decodeSummary(), offers: [lidl], now: now)
        let data = try JSONEncoder().encode(product)
        let decoded = try JSONDecoder().decode(GroceryProduct.self, from: data)
        #expect(decoded.id == "butter_250")
        #expect(BasicProduct.isBasic(decoded))
        #expect(decoded.prices.first?.productName == "Milbona Markenbutter")

        let legacy = #"""
        {"id":"a","retailer":"Lidl","storeLocation":"Deutschland","price":1.79,"observedAt":0,
         "source":"Open Prices","sourceDetail":"","confidence":1}
        """#
        let observation = try JSONDecoder().decode(PriceObservation.self, from: Data(legacy.utf8))
        #expect(observation.productName == nil)
    }
}

private func observationID(_ id: Int) -> String {
    String(format: "00000000-0000-4000-8000-%012ld", id)
}

private func decodeSummary() throws -> BasicSummary {
    let json = #"""
    {"basic_type":"butter_250","basic_name":"Butter · 250 g","position":2,"reference_amount":250,"reference_unit":"g","offer_count":3,"retailer_count":2,"min_comparable_price":1.79,"newest_observed_at":"2026-12-05T09:30:00Z"}
    """#
    return try PriceDecoding.makeDecoder().decode(BasicSummary.self, from: Data(json.utf8))
}

private func offer(_ id: Int, retailer: String, chain: String? = nil, retailerID: String? = nil, comparable: String?, price: String, regular: String? = nil,
                   product: String? = nil, brand: String? = nil, pack: String? = nil,
                   offerType: String? = nil, requiresApp: Bool? = nil, validUntil: String? = nil,
                   type: String = "butter_250", observedAt: String = "2026-12-05T09:30:00Z") throws -> BasicOffer {
    let packageObject: Any = pack.map { ["original": $0] } as Any? ?? NSNull()
    let object: [String: Any] = [
        "basic_type": type, "basic_name": "Butter · 250 g",
        "reference_amount": 250, "reference_unit": "g",
        "comparable_price": comparable as Any? ?? NSNull(),
        "observation_id": observationID(id),
        "retailer_name": retailer, "chain_name": chain as Any? ?? NSNull(),
        "retailer_id": retailerID as Any? ?? NSNull(), "price": price,
        "regular_price": regular as Any? ?? NSNull(),
        "product_name": product as Any? ?? NSNull(),
        "brand_name": brand as Any? ?? NSNull(),
        "package": packageObject,
        "offer_type": offerType as Any? ?? NSNull(),
        "observed_at": observedAt,
        "valid_until": validUntil as Any? ?? NSNull(),
        "requires_app": requiresApp as Any? ?? NSNull()
    ]
    return try PriceDecoding.makeDecoder().decode(BasicOffer.self, from: JSONSerialization.data(withJSONObject: object))
}
