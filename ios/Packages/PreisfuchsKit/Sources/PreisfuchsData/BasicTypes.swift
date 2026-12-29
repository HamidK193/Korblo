import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsDomain

/// Produkttyp („Basic“) aus `public_basic_summary`, z. B. „Butter · 250 g“.
/// Decode with PriceDecoding.makeDecoder(), like the other REST rows.
public struct BasicSummary: Decodable, Identifiable, Equatable, Sendable {
    public let basicType: String
    public let basicName: String
    public let position: Int
    public let referenceAmount: Decimal
    public let referenceUnit: String
    public let offerCount: Int
    public let retailerCount: Int
    /// Günstigster Preis umgerechnet auf die Referenzmenge über alle aktuellen Angebote.
    public let minComparablePrice: Decimal?
    public let newestObservedAt: Date?

    public var id: String { basicType }
    /// „je 250 g“, „je 1 kg“, „je 10 Stück“.
    public var referenceLabel: String { BasicReference.label(amount: referenceAmount, unit: referenceUnit) }

    private enum CodingKeys: String, CodingKey {
        case basicType, basicName, position, referenceAmount, referenceUnit
        case offerCount, retailerCount, minComparablePrice, newestObservedAt
    }

    public init(basicType: String, basicName: String, position: Int, referenceAmount: Decimal, referenceUnit: String,
                offerCount: Int, retailerCount: Int, minComparablePrice: Decimal?, newestObservedAt: Date?) {
        self.basicType = basicType
        self.basicName = basicName
        self.position = position
        self.referenceAmount = referenceAmount
        self.referenceUnit = referenceUnit
        self.offerCount = offerCount
        self.retailerCount = retailerCount
        self.minComparablePrice = minComparablePrice
        self.newestObservedAt = newestObservedAt
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        basicType = try values.decode(String.self, forKey: .basicType)
        basicName = try values.decode(String.self, forKey: .basicName)
        position = BasicDecoding.integer(values, .position) ?? 0
        referenceAmount = try values.decode(FlexibleNumber.self, forKey: .referenceAmount).value
        referenceUnit = try values.decode(String.self, forKey: .referenceUnit)
        offerCount = BasicDecoding.integer(values, .offerCount) ?? 0
        retailerCount = BasicDecoding.integer(values, .retailerCount) ?? 0
        minComparablePrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .minComparablePrice)?.value
        newestObservedAt = try? values.decodeIfPresent(Date.self, forKey: .newestObservedAt)
    }
}

/// Produkttyp für gespeicherte Korbeinträge, auch wenn gerade kein Angebot vorliegt.
public struct BasicTypeMetadata: Decodable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let referenceAmount: Decimal
    public let referenceUnit: String

    private enum CodingKeys: String, CodingKey {
        case id, name, referenceAmount, referenceUnit
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decode(String.self, forKey: .id)
        name = try values.decode(String.self, forKey: .name)
        referenceAmount = try values.decode(FlexibleNumber.self, forKey: .referenceAmount).value
        referenceUnit = try values.decode(String.self, forKey: .referenceUnit)
    }
}

/// Ein aktuelles Angebot eines Produkttyps aus `public_basic_prices`.
/// `source` und `source_url` werden bewusst nicht dekodiert: Am Preis steht keine Quelle
/// (Betreiberentscheidung 08.12.2026).
public struct BasicOffer: Decodable, Identifiable, Equatable, Sendable {
    public let basicType: String
    public let basicName: String
    public let referenceAmount: Decimal
    public let referenceUnit: String
    /// Preis umgerechnet auf `referenceAmount` (z. B. je 500 g).
    public let comparablePrice: Decimal?
    public let observationId: UUID
    public let articleId: UUID?
    public let productId: String?
    public let productName: String?
    public let brandName: String?
    public let retailerId: UUID?
    /// `retailer_id` als Text („netto_md“): der Händler einer Kette mit mehreren Händlern.
    public let retailerCode: String?
    public let retailerName: String
    /// Kette aus der Datenbank (Migration 20261214120000): „Netto Marken-Discount“ und „Netto (Stavenhagen)“ → „Netto“.
    public let chainName: String?
    public let storeId: UUID?
    public let price: Decimal
    public let regularPrice: Decimal?
    public let unitPrice: Decimal?
    public let unit: String?
    public let package: PackageInfo?
    public let observedAt: Date
    public let validUntil: LocalDate?
    public let offerType: String?
    public let requiresApp: Bool?
    public let appName: String?
    public let locationLabel: String?
    public let region: String?

    public var id: UUID { observationId }

    private enum CodingKeys: String, CodingKey {
        case basicType, basicName, referenceAmount, referenceUnit, comparablePrice
        case observationId, articleId, productId, productName, brandName
        case package
        case retailerId, retailerName, storeId, price, regularPrice, unitPrice, unit
        case observedAt, validUntil, offerType, requiresApp, appName, locationLabel, region, chainName
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        basicType = try values.decode(String.self, forKey: .basicType)
        basicName = try values.decode(String.self, forKey: .basicName)
        referenceAmount = try values.decode(FlexibleNumber.self, forKey: .referenceAmount).value
        referenceUnit = try values.decode(String.self, forKey: .referenceUnit)
        comparablePrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .comparablePrice)?.value
        observationId = try values.decode(UUID.self, forKey: .observationId)
        articleId = try? values.decodeIfPresent(UUID.self, forKey: .articleId)
        productId = try? values.decodeIfPresent(String.self, forKey: .productId)
        productName = try? values.decodeIfPresent(String.self, forKey: .productName)
        brandName = try? values.decodeIfPresent(String.self, forKey: .brandName)
        retailerId = try? values.decodeIfPresent(UUID.self, forKey: .retailerId)
        retailerCode = try? values.decodeIfPresent(String.self, forKey: .retailerId)
        retailerName = try values.decode(String.self, forKey: .retailerName)
        chainName = try? values.decodeIfPresent(String.self, forKey: .chainName)
        storeId = try? values.decodeIfPresent(UUID.self, forKey: .storeId)
        price = try values.decode(FlexibleNumber.self, forKey: .price).value
        regularPrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .regularPrice)?.value
        unitPrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .unitPrice)?.value
        unit = try? values.decodeIfPresent(String.self, forKey: .unit)
        self.package = try? values.decodeIfPresent(PackageInfo.self, forKey: .package)
        observedAt = try values.decode(Date.self, forKey: .observedAt)
        validUntil = try? values.decodeIfPresent(LocalDate.self, forKey: .validUntil)
        offerType = try? values.decodeIfPresent(String.self, forKey: .offerType)
        requiresApp = try? values.decodeIfPresent(Bool.self, forKey: .requiresApp)
        appName = try? values.decodeIfPresent(String.self, forKey: .appName)
        locationLabel = try? values.decodeIfPresent(String.self, forKey: .locationLabel)
        region = try? values.decodeIfPresent(String.self, forKey: .region)
    }

    /// „je 250 g“, „je 1 kg“, „je 10 Stück“.
    public var referenceLabel: String { BasicReference.label(amount: referenceAmount, unit: referenceUnit) }

    /// Name der Kette: `chain_name`, sonst wie bisher der Händlername (Rückfall, wie web/src/basics.ts).
    public var chainLabel: String { Self.nonEmpty(chainName) ?? retailerName }

    /// Artikelname, ersatzweise der Typname.
    public var displayName: String { Self.nonEmpty(productName) ?? basicName }

    /// Packungsangabe wie „250 g“, falls vorhanden.
    public var packageLabel: String? { Self.nonEmpty(self.package?.original) }

    /// Normalpreis zum Durchstreichen; ein Wert unter oder gleich dem Preis wäre irreführend.
    public var strikethroughPrice: Decimal? {
        guard let regularPrice, regularPrice > price else { return nil }
        return regularPrice
    }

    public var isAppOffer: Bool { requiresApp == true || offerType == "app_discount" }

    public var appRequirementText: String? {
        guard isAppOffer else { return nil }
        return "Nur mit \(Self.nonEmpty(appName) ?? "Händler-App")"
    }

    public func isActive(at date: Date, calendar: Calendar = .preisfuchs) -> Bool {
        guard let validUntil, let nextDay = validUntil.nextDayStart(in: calendar) else { return true }
        return nextDay > date
    }

    public func isStale(at date: Date, maxAgeDays: Int = PricingRules.staleAfterDays) -> Bool {
        date.timeIntervalSince(observedAt) > Double(maxAgeDays) * 24 * 60 * 60
    }

    /// Je Kette das günstigste gültige Angebot, sortiert nach Vergleichspreis.
    /// Bei gleichem Vergleichspreis zuerst ohne App-Bedingung, dann die neuere Beobachtung.
    public static func cheapestPerRetailer(_ offers: [BasicOffer], now: Date = .now) -> [BasicOffer] {
        var best: [String: BasicOffer] = [:]
        for offer in offers where offer.isActive(at: now) {
            let key = offer.retailerKey
            guard !key.isEmpty else { continue }
            if let current = best[key], !precedes(offer, current) { continue }
            best[key] = offer
        }
        return best.values.sorted(by: precedes)
    }

    private var retailerKey: String {
        chainLabel.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ").lowercased()
    }

    static func precedes(_ left: BasicOffer, _ right: BasicOffer) -> Bool {
        switch (left.comparablePrice, right.comparablePrice) {
        case let (leftPrice?, rightPrice?) where leftPrice != rightPrice:
            return leftPrice < rightPrice
        case (.some, .none):
            return true
        case (.none, .some):
            return false
        default:
            break
        }
        if left.isAppOffer != right.isAppOffer { return !left.isAppOffer }
        if left.observedAt != right.observedAt { return left.observedAt > right.observedAt }
        if left.price != right.price { return left.price < right.price }
        let names = left.retailerName.localizedStandardCompare(right.retailerName)
        if names != .orderedSame { return names == .orderedAscending }
        return left.observationId.uuidString < right.observationId.uuidString
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
        return trimmed
    }
}

/// Beschriftung der Vergleichsmenge eines Produkttyps.
public enum BasicReference {
    /// „je 250 g“, „je 1 kg“, „je 1,5 l“, „je 10 Stück“.
    public static func label(amount: Decimal, unit: String) -> String {
        "je \(amountText(amount: amount, unit: unit))"
    }

    /// 1000 g → „1 kg“, 1500 ml → „1,5 l“, 10 Stück bleibt „10 Stück“.
    public static func amountText(amount: Decimal, unit: String) -> String {
        let trimmed = unit.trimmingCharacters(in: .whitespacesAndNewlines)
        switch trimmed.lowercased() {
        case "g" where amount >= 1000:
            return "\(number(amount / 1000)) kg"
        case "ml" where amount >= 1000:
            return "\(number(amount / 1000)) l"
        default:
            return trimmed.isEmpty ? number(amount) : "\(number(amount)) \(trimmed)"
        }
    }

    private static func number(_ value: Decimal) -> String {
        NSDecimalNumber(decimal: value).stringValue.replacingOccurrences(of: ".", with: ",")
    }
}

public protocol BasicTypesServicing: Sendable {
    func basicSummaries() async throws -> [BasicSummary]
    func basicTypeMetadata(types: [String]) async throws -> [BasicTypeMetadata]
    func basicOffers(type: String) async throws -> [BasicOffer]
    /// Angebote mehrerer Typen auf einmal (Startseite: Karten rechnen wie das Produkt-Blatt).
    func basicOffers(types: [String]) async throws -> [BasicOffer]
}

public extension BasicTypesServicing {
    func basicTypeMetadata(types: [String]) async throws -> [BasicTypeMetadata] { [] }

    /// Ersatz für Dienste ohne Sammelabfrage: Typ für Typ.
    func basicOffers(types: [String]) async throws -> [BasicOffer] {
        var offers: [BasicOffer] = []
        for type in types {
            try Task.checkCancellation()
            offers += try await basicOffers(type: type)
        }
        return offers
    }
}

extension ArticleSearchService: BasicTypesServicing {
    /// Nur Typen mit aktuellen Preisen, Reihenfolge wie data/product_types.json.
    public func basicSummaries() async throws -> [BasicSummary] {
        try Task.checkCancellation()
        let data = try await perform(request(path: "rest/v1/public_basic_summary", query: [
            URLQueryItem(name: "select", value: "*"),
            URLQueryItem(name: "order", value: "position")
        ]))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([BasicSummary].self, from: data)
    }

    public func basicTypeMetadata(types: [String]) async throws -> [BasicTypeMetadata] {
        let wanted = Set(types.filter(BasicProduct.isKnownType))
        guard !wanted.isEmpty else { return [] }
        try Task.checkCancellation()
        let data = try await perform(request(path: "rest/v1/product_types", query: [
            URLQueryItem(name: "select", value: "id,name,reference_amount,reference_unit"),
            URLQueryItem(name: "id", value: "in.(\(wanted.sorted().joined(separator: ",")))")
        ]))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([BasicTypeMetadata].self, from: data).filter {
            wanted.contains($0.id) && $0.referenceAmount > 0
                && !$0.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                && !$0.referenceUnit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    /// Alle aktuellen Angebote mehrerer Typen in einer Abfrage (wenige hundert Zeilen, wie
    /// `loadAllBasicOffers` in web/src/basics.ts), günstigster Vergleichspreis zuerst.
    public func basicOffers(types: [String]) async throws -> [BasicOffer] {
        let wanted = types.filter { !$0.isEmpty && $0.allSatisfy { $0.isLetter || $0.isNumber || $0 == "_" } }
        guard !wanted.isEmpty else { return [] }
        try Task.checkCancellation()
        let data = try await perform(request(path: "rest/v1/public_basic_prices", query: [
            URLQueryItem(name: "basic_type", value: "in.(\(wanted.joined(separator: ",")))"),
            URLQueryItem(name: "order", value: "comparable_price"),
            URLQueryItem(name: "limit", value: "5000")
        ]))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([BasicOffer].self, from: data)
    }

    /// Alle aktuellen Angebote eines Typs, günstigster Vergleichspreis zuerst.
    public func basicOffers(type: String) async throws -> [BasicOffer] {
        try Task.checkCancellation()
        let data = try await perform(request(path: "rest/v1/public_basic_prices", query: [
            URLQueryItem(name: "basic_type", value: "eq.\(type)"),
            URLQueryItem(name: "order", value: "comparable_price")
        ]))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([BasicOffer].self, from: data)
    }
}

/// PostgREST liefert Zählwerte je nach Einstellung als Zahl oder Text.
private enum BasicDecoding {
    static func integer<Key: CodingKey>(_ container: KeyedDecodingContainer<Key>, _ key: Key) -> Int? {
        if let value = try? container.decodeIfPresent(Int.self, forKey: key) { return value }
        guard let number = try? container.decodeIfPresent(FlexibleNumber.self, forKey: key) else { return nil }
        return NSDecimalNumber(decimal: number.value).intValue
    }
}
