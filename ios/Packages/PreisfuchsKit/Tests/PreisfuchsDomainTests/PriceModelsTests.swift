import Foundation
import PreisfuchsDomain
import Testing

@Suite("Preisvergleich")
struct PriceModelsTests {
    @Test("Aldi Nord und Aldi Süd bleiben getrennte Händler; „Aldi“ ohne Zusatz wird nicht Aldi Süd")
    func aldiRegionsStaySeparate() {
        #expect(observation("nord", retailer: "ALDI Nord").normalizedRetailer == "aldi_nord")
        #expect(observation("sued", retailer: "Aldi Süd").normalizedRetailer == "aldi")
        #expect(observation("edeka", retailer: "E-Center").normalizedRetailer == "edeka")
        let open = observation("aldi", retailer: "Aldi")
        #expect(open.normalizedRetailer != "aldi")
        #expect(open.chainID == nil)
    }

    @Test("Ketten-Erkennung fasst Schreibweisen und Filialzusätze zusammen", arguments: [
        ("REWE", "rewe"), ("Rewe City", "rewe"), ("LIDL", "lidl"), ("Lidl Dienstleistung", "lidl"),
        ("EDEKA Center", "edeka"), ("E center", "edeka"), ("Kaufland", "kaufland"), ("PENNY", "penny"),
        ("Penny Markt", "penny"), ("Netto Marken-Discount", "netto"), ("NORMA", "norma"),
        ("ALDI SÜD", "aldi"), ("Aldi Sued", "aldi"), ("Aldi Nord", "aldi_nord"), ("  Lidl  ", "lidl")
    ])
    func chainDetection(retailer: String, expected: String) {
        #expect(observation("chain", retailer: retailer).normalizedRetailer == expected)
        #expect(observation("chain", retailer: retailer).chainID == expected)
    }

    @Test("Netto Marken-Discount, Netto (Stavenhagen) und „Netto“ allein sind die Kette Netto (09.12.2026)")
    func nettoCompaniesFormOneChain() {
        let discount = observation("md", retailer: "Netto Marken-Discount")
        let stavenhagen = observation("dansk", retailer: "Netto (Stavenhagen)")
        #expect(discount.normalizedRetailer == "netto")
        #expect(stavenhagen.normalizedRetailer == "netto")
        #expect(stavenhagen.chainID == "netto")
        #expect(observation("netto", retailer: "Netto").chainID == "netto")
        #expect(Chains.memberID(forRetailer: "Netto (Stavenhagen)") == "netto_dansk")
        #expect(Chains.memberID(forRetailer: "Netto") == nil)
        #expect(Chains.memberKey(for: "Netto Marken-Discount") == "netto:netto_md")
        #expect(Chains.memberKey(for: "Lidl") == "lidl")
    }

    @Test("Netto: die neueste Beobachtung gilt je Händler, dann zählt der günstigste; im Umkreis nur der Händler vor Ort")
    func nettoCheapestCompanyInScope() {
        let product = product(prices: [
            observation("dansk", retailer: "Netto (Stavenhagen)", price: "0.79", observedAt: "2026-11-20T12:00:00Z"),
            observation("md", retailer: "Netto Marken-Discount", price: "0.99", observedAt: "2026-11-25T12:00:00Z"),
            observation("lidl", retailer: "Lidl", price: "1.09")
        ])
        let now = date("2026-11-27T12:00:00Z")
        #expect(product.comparisonPrices(now: now).map(\.id) == ["dansk", "lidl"])
        let onlyDiscount = Chains.nearbyKeys(forStores: ["Netto Marken-Discount", "Lidl"])
        #expect(onlyDiscount == ["netto", "netto:netto_md", "lidl"])
        #expect(product.comparisonPrices(now: now, nearby: onlyDiscount).map(\.id) == ["md", "lidl"])
        #expect(product.comparisonPrices(now: now, nearby: ["lidl"]).map(\.id) == ["lidl"])
        #expect(Chains.isNearby(retailer: "Netto", in: Chains.nearbyKeys(forStores: ["Netto (Stavenhagen)"])))
        #expect(!Chains.isNearby(retailer: "Netto Marken-Discount", in: Chains.nearbyKeys(forStores: ["Netto"])))
        #expect(Chains.isNearby(retailer: "Netto (Stavenhagen)", in: nil))
        #expect(!Chains.isNearby(retailer: "dm-drogerie markt", in: nil))
    }

    @Test("Andere Händler: bekannte heißen wie in data/chains.json, unbekannte klein ohne Satzzeichen")
    func otherRetailersStaySeparate() {
        #expect(observation("dm", retailer: "dm-drogerie markt").normalizedRetailer == "dm")
        #expect(observation("dm2", retailer: "dm").normalizedRetailer == "dm")
        #expect(observation("mk", retailer: "Marktkauf").normalizedRetailer == "marktkauf")
        #expect(observation("rossmann", retailer: "Rossmann").normalizedRetailer == "rossmann")
        #expect(observation("asia", retailer: "Go-Asia").normalizedRetailer == "go asia")
        #expect(observation("dm", retailer: "dm-drogerie markt").chainID == nil)
    }

    @Test("Je Händler und Preisbedingung zählt die neueste Beobachtung")
    func newestObservationWinsPerCondition() {
        let product = product(prices: [
            observation("old", retailer: "Lidl", price: "0.89", observedAt: "2026-11-20T12:00:00Z"),
            observation("new", retailer: "Lidl", price: "0.99", observedAt: "2026-11-25T12:00:00Z"),
            observation("aldi", retailer: "Aldi Nord", price: "1.10")
        ])

        #expect(product.comparisonPrices(now: date("2026-11-27T12:00:00Z")).map(\.id) == ["new", "aldi"])
    }

    @Test("App- und personalisierte Preise werden standardmäßig ausgeschlossen")
    func restrictedPricesAreOptIn() {
        let product = product(prices: [
            observation("regular", retailer: "Lidl", price: "1.05"),
            observation("app", retailer: "Lidl", price: "0.89", offerType: "app_discount", requiresApp: true),
            observation("personal", retailer: "Lidl", price: "0.50", personalized: true)
        ])

        #expect(product.cheapestPrice(now: date("2026-11-27T12:00:00Z"))?.id == "regular")
        #expect(product.cheapestPrice(
            includeAppDiscounts: true,
            includePersonalizedDiscounts: true,
            now: date("2026-11-27T12:00:00Z")
        )?.id == "personal")
    }

    @Test("Die Marktpreisliste ist unabhängig von der Eingabereihenfolge nach Preis sortiert")
    func sortedComparisonIsStable() {
        let observations = [
            observation("rewe", retailer: "Rewe", price: "1.20"),
            observation("lidl", retailer: "Lidl", price: "0.99"),
            observation("edeka", retailer: "Edeka", price: "1.20"),
            observation("aldi", retailer: "Aldi Nord", price: "0.99")
        ]
        let now = date("2026-11-27T12:00:00Z")
        let expected = ["aldi", "lidl", "edeka", "rewe"]
        #expect(product(prices: observations).comparisonPrices(now: now).map(\.id) == expected)
        #expect(product(prices: Array(observations.reversed())).comparisonPrices(now: now).map(\.id) == expected)
    }

    @Test("Gleiche Beobachtungszeit und gleicher Preis haben einen stabilen ID-Tiebreak")
    func duplicateObservationsHaveStableWinner() {
        let observations = [observation("b", retailer: "Lidl"), observation("a", retailer: "Lidl")]
        let now = date("2026-11-27T12:00:00Z")
        #expect(product(prices: observations).comparisonPrices(now: now).map(\.id) == ["a"])
        #expect(product(prices: Array(observations.reversed())).comparisonPrices(now: now).map(\.id) == ["a"])
    }

    @Test("Alte Beobachtungen bleiben vergleichbar und werden als veraltet markiert")
    func staleObservationsRemainVisible() {
        let old = observation("old", retailer: "Lidl", price: "0.50", observedAt: "2026-10-01T12:00:00Z")
        let recent = observation("recent", retailer: "Rewe", price: "1.00")
        let now = date("2026-11-27T12:00:00Z")
        let prices = product(prices: [recent, old]).comparisonPrices(now: now)
        #expect(prices.map(\.id) == ["old", "recent"])
        #expect(prices.first?.isStale(at: now) == true)
        #expect(!recent.isStale(at: now))
    }

    @Test("Preis ist bis zum Ende des Berliner Gültigkeitstags aktiv")
    func validUntilIncludesBerlinDay() {
        let price = observation("valid", retailer: "Rewe", validUntil: "2026-11-27")
        let calendar = Calendar.preisfuchs
        let finalMoment = date("2026-11-27T22:59:59Z") // 23:59:59 in Berlin (CET)
        let nextDay = date("2026-11-27T23:00:00Z")

        #expect(price.isActive(at: finalMoment, calendar: calendar))
        #expect(!price.isActive(at: nextDay, calendar: calendar))
    }

    @Test("LocalDate dekodiert sowohl ein Datum als auch ein ISO-Datum")
    func localDateDecodesDateFormats() throws {
        let decoder = JSONDecoder()
        let dateOnly = try decoder.decode(LocalDate.self, from: Data("\"2026-11-27\"".utf8))
        let isoDate = try decoder.decode(LocalDate.self, from: Data("\"2026-11-27T00:00:00Z\"".utf8))

        #expect(dateOnly == isoDate)
        #expect(dateOnly.description == "2026-11-27")
        #expect(LocalDate(string: "2026-02-30") == nil)
    }

    @Test("Veraltungsgrenze ist 30 Tage")
    func staleBoundaryIsThirtyDays() {
        let price = observation("old", retailer: "Rewe", observedAt: "2026-10-28T12:00:00Z")
        #expect(!price.isStale(at: date("2026-11-27T12:00:00Z")))
        #expect(price.isStale(at: date("2026-11-27T12:00:01Z")))
    }

    @Test("Quellenalter wird in deutscher Sprache angezeigt")
    func freshnessTextUsesObservedDate() {
        #expect(PriceFormatting.freshnessText(
            observedAt: date("2026-11-26T12:00:00Z"),
            now: date("2026-11-27T12:00:00Z")
        ) == "gestern beobachtet")
        #expect(PriceFormatting.freshnessText(
            observedAt: date("2026-10-01T12:00:00Z"),
            now: date("2026-11-27T12:00:00Z")
        ).contains("möglicherweise veraltet"))
        let expiry = LocalDate(string: "2026-11-27")!
        #expect(PriceFormatting.validityText(expiry) == "gültig bis 27.11.2026")
    }

    @Test("Betrag im Eingabefeld hat immer zwei Nachkommastellen und ein Komma")
    func amountInput() {
        #expect(PriceFormatting.amountInput(Decimal(string: "1.5")!) == "1,50")
        #expect(PriceFormatting.amountInput(2) == "2,00")
        #expect(PriceFormatting.amountInput(Decimal(string: "0.99")!) == "0,99")
        #expect(PriceFormatting.amountInput(Decimal(string: "1234.5")!) == "1234,50")
    }
}

private func product(prices: [PriceObservation]) -> GroceryProduct {
    GroceryProduct(
        id: "milk",
        name: "Milch 1,5 %",
        category: "Molkerei",
        packageSize: "1 l",
        symbolName: "carton",
        prices: prices
    )
}

private func observation(
    _ id: String,
    retailer: String,
    price: String = "1.00",
    observedAt: String = "2026-11-26T12:00:00Z",
    validUntil: String? = nil,
    offerType: String? = nil,
    requiresApp: Bool? = nil,
    personalized: Bool? = nil
) -> PriceObservation {
    PriceObservation(
        id: id,
        retailer: retailer,
        storeLocation: "Deutschland",
        price: Decimal(string: price)!,
        observedAt: date(observedAt),
        source: "Test",
        sourceDetail: "Testbeobachtung",
        confidence: 1,
        offerType: offerType,
        requiresApp: requiresApp,
        personalized: personalized,
        validUntil: validUntil.flatMap(LocalDate.init(string:))
    )
}

private func date(_ string: String) -> Date {
    ISO8601DateFormatter().date(from: string)!
}
