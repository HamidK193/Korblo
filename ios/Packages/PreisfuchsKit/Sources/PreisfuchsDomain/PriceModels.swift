import Foundation

public enum PricingRules {
    public static let staleAfterDays = 30
}

public struct LocalDate: Codable, Hashable, Comparable, Sendable, CustomStringConvertible {
    public let year: Int
    public let month: Int
    public let day: Int

    public init?(string: String) {
        let prefix = String(string.prefix(10))
        let parts = prefix.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              parts[0].count == 4,
              parts[1].count == 2,
              parts[2].count == 2,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2])
        else { return nil }

        var components = DateComponents()
        components.calendar = Calendar(identifier: .gregorian)
        components.timeZone = TimeZone(secondsFromGMT: 0)
        components.year = year
        components.month = month
        components.day = day
        guard let date = components.calendar?.date(from: components) else { return nil }
        let verified = components.calendar?.dateComponents([.year, .month, .day], from: date)
        guard verified?.year == year, verified?.month == month, verified?.day == day else { return nil }

        self.year = year
        self.month = month
        self.day = day
    }

    public var description: String {
        String(format: "%04d-%02d-%02d", year, month, day)
    }

    public static func < (lhs: LocalDate, rhs: LocalDate) -> Bool {
        if lhs.year != rhs.year { return lhs.year < rhs.year }
        if lhs.month != rhs.month { return lhs.month < rhs.month }
        return lhs.day < rhs.day
    }

    public func startOfDay(in calendar: Calendar = .preisfuchs) -> Date {
        var components = DateComponents()
        components.year = year
        components.month = month
        components.day = day
        return calendar.date(from: components) ?? .distantPast
    }

    public func nextDayStart(in calendar: Calendar = .preisfuchs) -> Date? {
        calendar.date(byAdding: .day, value: 1, to: startOfDay(in: calendar))
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let value = try container.decode(String.self)
        guard let parsed = LocalDate(string: value) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Invalid ISO calendar date: \(value)")
        }
        self = parsed
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(description)
    }
}

public struct GroceryProduct: Identifiable, Codable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let category: String
    public let packageSize: String
    public let symbolName: String
    public let prices: [PriceObservation]
    public let imageURL: URL?
    public let imageSourceURL: URL?
    public let imageLicense: String?
    public let imageAttribution: String?
    public let brandName: String?
    public let brandType: String?
    /// Siegel aus den Produktdaten (`labels_tags` aus `public_catalog_articles`, z. B. `en:organic`); nil = unbekannt.
    public let labels: [String]?

    // Compatible with both ordinary Codable and snake_case cache encoders/decoders.
    private enum CodingKeys: String, CodingKey {
        case id, name, category, packageSize, symbolName, prices
        case imageURL = "imageUrl"
        case imageSourceURL = "imageSourceUrl"
        case imageLicense, imageAttribution, brandName, brandType, labels
    }

    public init(
        id: String,
        name: String,
        category: String,
        packageSize: String,
        symbolName: String,
        prices: [PriceObservation],
        imageURL: URL? = nil,
        imageSourceURL: URL? = nil,
        imageLicense: String? = nil,
        imageAttribution: String? = nil,
        brandName: String? = nil,
        brandType: String? = nil,
        labels: [String]? = nil
    ) {
        self.id = id
        self.name = name
        self.category = category
        self.packageSize = packageSize
        self.symbolName = symbolName
        self.prices = prices
        self.imageURL = imageURL
        self.imageSourceURL = imageSourceURL
        self.imageLicense = imageLicense
        self.imageAttribution = imageAttribution
        self.brandName = brandName
        self.brandType = brandType
        self.labels = labels
    }

    public func cheapestPrice(
        includeAppDiscounts: Bool = false,
        includePersonalizedDiscounts: Bool = false,
        now: Date = .now
    ) -> PriceObservation? {
        comparisonPrices(
            includeAppDiscounts: includeAppDiscounts,
            includePersonalizedDiscounts: includePersonalizedDiscounts,
            now: now
        ).first
    }

    /// Hat der Artikel einen gültigen Preis für alle? Ohne einen solchen steht er vorerst in keiner Liste
    /// (Betreiberentscheidung 14.12.2026, docs/APP_ABGLEICH.md „Artikel ohne Preis“). Nur Korb und Favoriten
    /// zeigen ihn weiter, wenn die Person ihn selbst hineingelegt hat.
    public func hasCurrentPrice(now: Date = .now) -> Bool {
        cheapestPrice(now: now) != nil
    }

    /// Je Markt ein Preis, der günstigste zuerst. `nearby`: Märkte im Umkreis (`Chains.nearbyKeys`); gesetzt, zählen
    /// nur Preise von dort (bei Netto je Händler, `Chains.isNearby`), bevor je Kette der günstigste gewählt wird.
    public func comparisonPrices(
        includeAppDiscounts: Bool = false,
        includePersonalizedDiscounts: Bool = false,
        now: Date = .now,
        nearby: Set<String>? = nil
    ) -> [PriceObservation] {
        let eligible = prices.filter { price in
            price.isActive(at: now)
                && (includeAppDiscounts || !price.isAppDiscount)
                && (includePersonalizedDiscounts || price.personalized != true)
                && (nearby.map { Chains.isNearby(retailer: price.retailer, in: $0) } ?? true)
        }

        // Neueste Beobachtung je Händler (bei Netto je Firma: ein Preis von Netto Marken-Discount verdrängt keinen
        // von Netto (Stavenhagen)), danach je Kette die günstigste.
        let latestByCondition = eligible.reduce(into: [String: PriceObservation]()) { result, candidate in
            let key = "\(Chains.memberKey(for: candidate.retailer)):\(candidate.priceConditionKey)"
            guard let current = result[key] else {
                result[key] = candidate
                return
            }
            if candidate.observedAt > current.observedAt
                || (candidate.observedAt == current.observedAt && candidate.price < current.price)
                || (candidate.observedAt == current.observedAt && candidate.price == current.price && candidate.id < current.id) {
                result[key] = candidate
            }
        }

        let bestByRetailer = latestByCondition.values.reduce(into: [String: PriceObservation]()) { result, candidate in
            let key = candidate.normalizedRetailer
            guard let current = result[key] else {
                result[key] = candidate
                return
            }
            if candidate.price < current.price
                || (candidate.price == current.price && candidate.priceRestrictionRank < current.priceRestrictionRank) {
                result[key] = candidate
            }
        }

        return bestByRetailer.values.sorted { left, right in
            if left.price != right.price { return left.price < right.price }
            if left.priceRestrictionRank != right.priceRestrictionRank {
                return left.priceRestrictionRank < right.priceRestrictionRank
            }
            return left.normalizedRetailer < right.normalizedRetailer
        }
    }
}

public struct PriceObservation: Identifiable, Codable, Hashable, Sendable {
    public let id: String
    public let retailer: String
    public let storeLocation: String
    public let price: Decimal
    public let unitPrice: Decimal?
    public let unit: String?
    public let observedAt: Date
    public let source: String
    public let sourceDetail: String
    public let confidence: Double
    public let offerType: String?
    public let requiresApp: Bool?
    public let appName: String?
    public let couponActivationRequired: Bool?
    public let personalized: Bool?
    public let regularPrice: Decimal?
    public let validFrom: LocalDate?
    public let validUntil: LocalDate?
    public let discountDescription: String?
    /// Konkreter Artikel hinter dem Preis, wenn das Produkt ein Produkttyp („Basic“) ist,
    /// z. B. „Milbona Butter“. Fehlt bei gewöhnlichen Artikeln.
    public let productName: String?
    /// Nur bei Basics mit abweichender Packung: die Bezugsmenge („400 g“), auf die `price` umgerechnet ist.
    /// Am Preis steht dann „umgerechnet auf 400 g“ (Regel der Zentrale, 13.12.2026).
    public let convertedTo: String?

    public init(
        id: String,
        retailer: String,
        storeLocation: String,
        price: Decimal,
        unitPrice: Decimal? = nil,
        unit: String? = nil,
        observedAt: Date,
        source: String,
        sourceDetail: String,
        confidence: Double,
        offerType: String? = nil,
        requiresApp: Bool? = nil,
        appName: String? = nil,
        couponActivationRequired: Bool? = nil,
        personalized: Bool? = nil,
        regularPrice: Decimal? = nil,
        validFrom: LocalDate? = nil,
        validUntil: LocalDate? = nil,
        discountDescription: String? = nil,
        productName: String? = nil,
        convertedTo: String? = nil
    ) {
        self.id = id
        self.retailer = retailer
        self.storeLocation = storeLocation
        self.price = price
        self.unitPrice = unitPrice
        self.unit = unit
        self.observedAt = observedAt
        self.source = source
        self.sourceDetail = sourceDetail
        self.confidence = confidence
        self.offerType = offerType
        self.requiresApp = requiresApp
        self.appName = appName
        self.couponActivationRequired = couponActivationRequired
        self.personalized = personalized
        self.regularPrice = regularPrice
        self.validFrom = validFrom
        self.validUntil = validUntil
        self.discountDescription = discountDescription
        self.productName = productName
        self.convertedTo = convertedTo
    }

    public var isAppDiscount: Bool {
        requiresApp == true || offerType == "app_discount"
    }

    public var priceConditionKey: String {
        if personalized == true { return "personalized-app" }
        if isAppDiscount { return "public-app" }
        return "public"
    }

    public var priceRestrictionRank: Int {
        if personalized == true { return 2 }
        if isAppDiscount { return 1 }
        return 0
    }

    public var appRequirementText: String? {
        guard isAppDiscount else { return nil }
        let personalization = personalized == true ? " · personalisiert" : ""
        return "Nur mit \(appName ?? "Händler-App")\(personalization)"
    }

    /// Markt-Schlüssel: die Kennung der Kette aus `data/chains.json` („ALDI SÜD“ → `aldi`, „Netto (Stavenhagen)“
    /// → `netto`), sonst der Name in Vergleichsschreibweise („Go Asia“ → „go asia“). Ein offener Name wie
    /// „Aldi“ (Nord oder Süd?) bekommt nie die Kennung einer Kette, damit er nicht mit Aldi Süd zusammenfällt.
    public var normalizedRetailer: String { Chains.retailerKey(for: retailer) }

    /// Standardkette für Vergleiche (Liste, Umkreis), sonst nil.
    public var chainID: String? { Chains.standardID(for: retailer) }

    /// Anzeigename: der Name der Standardkette („Netto (Stavenhagen)“ und „Netto Marken-Discount“ → „Netto“,
    /// „ALDI SÜD“ → „Aldi Süd“), sonst der Händlername aus der Beobachtung.
    public var marketName: String { chainID.flatMap { Chains.chain(id: $0)?.name } ?? retailer }

    public func isActive(at date: Date, calendar: Calendar = .preisfuchs) -> Bool {
        if let validFrom, validFrom.startOfDay(in: calendar) > date { return false }
        if let validUntil,
           let nextDay = validUntil.nextDayStart(in: calendar),
           nextDay <= date {
            return false
        }
        return true
    }

    public func isStale(at date: Date, maxAgeDays: Int = PricingRules.staleAfterDays) -> Bool {
        date.timeIntervalSince(observedAt) > Double(maxAgeDays) * 24 * 60 * 60
    }
}

public extension Calendar {
    static var preisfuchs: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = Locale(identifier: "de_DE")
        calendar.timeZone = TimeZone(identifier: "Europe/Berlin") ?? .current
        return calendar
    }
}

public enum PriceFormatting {
    private static let locale = Locale(identifier: "de_DE")

    public static func euro(_ value: Decimal) -> String {
        value.formatted(.currency(code: "EUR").locale(locale))
    }

    public static func unitPrice(_ value: Decimal, unit: String) -> String {
        "\(euro(value)) / \(unit)"
    }

    /// Betrag für ein Eingabefeld: zwei Nachkommastellen mit Komma, ohne Währung und Tausenderpunkt („1,50“).
    public static func amountInput(_ value: Decimal) -> String {
        value.formatted(.number.precision(.fractionLength(2)).grouping(.never).locale(locale))
    }

    /// Einmal gebauter Kalender (Europe/Berlin) statt eines DateFormatter je Zeile und Darstellung.
    private static let calendar = Calendar.preisfuchs

    /// Kalendertag in Europe/Berlin („03.12.2026“).
    public static func date(_ value: Date) -> String {
        let day = calendar.dateComponents([.year, .month, .day], from: value)
        return String(format: "%02d.%02d.%04d", day.day ?? 0, day.month ?? 0, day.year ?? 0)
    }

    /// Kurzes Datum am Preis („03.12.26“, AGENTS.md), klein unten rechts.
    public static func shortDate(_ value: Date) -> String {
        let day = calendar.dateComponents([.year, .month, .day], from: value)
        return String(format: "%02d.%02d.%02d", day.day ?? 0, day.month ?? 0, (day.year ?? 0) % 100)
    }

    public static func date(_ value: LocalDate) -> String {
        String(format: "%02d.%02d.%04d", value.day, value.month, value.year)
    }

    /// Kalendertag im kurzen Format am Preis („09.12.26“), ohne Zeitzonen-Umrechnung.
    public static func shortDate(_ value: LocalDate) -> String {
        String(format: "%02d.%02d.%02d", value.day, value.month, value.year % 100)
    }

    public static func freshnessText(observedAt: Date, now: Date, calendar: Calendar = .preisfuchs) -> String {
        let observedDay = calendar.startOfDay(for: observedAt)
        let currentDay = calendar.startOfDay(for: now)
        let days = calendar.dateComponents([.day], from: observedDay, to: currentDay).day ?? 0
        if days <= 0 { return "heute beobachtet" }
        if days == 1 { return "gestern beobachtet" }
        if days > PricingRules.staleAfterDays {
            return "vor \(days) Tagen beobachtet · möglicherweise veraltet"
        }
        return "vor \(days) Tagen beobachtet"
    }

    public static func validityText(_ value: LocalDate?) -> String? {
        guard let value else { return nil }
        return "gültig bis \(date(value))"
    }
}
