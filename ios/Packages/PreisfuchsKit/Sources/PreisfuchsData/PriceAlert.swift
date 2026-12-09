import Foundation
import PreisfuchsDomain

/// Ein Preisalarm des Kontos aus `rpc('my_price_alerts')` (docs/PREISALARME.md).
/// Preise sind Beobachtungen mit Datum, keine Live-Preise.
public struct PriceAlert: Decodable, Identifiable, Hashable, Sendable {
    public let id: UUID
    /// Katalogartikel: article_id (klein geschrieben), Basics: Typ-ID wie `butter_250`.
    public let itemID: String
    public let itemName: String
    /// Wunschpreis; nil = „günstiger als der Bestpreis beim Anlegen“ (`baselinePrice`).
    public let maxPrice: Decimal?
    public let baselinePrice: Decimal?
    public let createdAt: Date?
    public let bestPrice: Decimal?
    public let bestRetailer: String?
    public let bestObservedAt: Date?
    public let matchPrice: Decimal?
    public let matchRetailer: String?
    public let matchObservedAt: Date?
    public let matchedAt: Date?
    public let unread: Bool
    /// Ohne Plus werden nur die 3 ältesten Alarme geprüft, die anderen sind pausiert.
    public let paused: Bool

    public init(id: UUID, itemID: String, itemName: String, maxPrice: Decimal? = nil, baselinePrice: Decimal? = nil,
                createdAt: Date? = nil, bestPrice: Decimal? = nil, bestRetailer: String? = nil, bestObservedAt: Date? = nil,
                matchPrice: Decimal? = nil, matchRetailer: String? = nil, matchObservedAt: Date? = nil,
                matchedAt: Date? = nil, unread: Bool = false, paused: Bool = false) {
        self.id = id
        self.itemID = itemID
        self.itemName = itemName
        self.maxPrice = maxPrice
        self.baselinePrice = baselinePrice
        self.createdAt = createdAt
        self.bestPrice = bestPrice
        self.bestRetailer = bestRetailer
        self.bestObservedAt = bestObservedAt
        self.matchPrice = matchPrice
        self.matchRetailer = matchRetailer
        self.matchObservedAt = matchObservedAt
        self.matchedAt = matchedAt
        self.unread = unread
        self.paused = paused
    }

    /// Basics-Alarme vergleichen Preise je Bezugsmenge („ab 1,59 € je 250 g“).
    public var isBasic: Bool { !PriceAlertDraft.isArticleID(itemID) }
    public var hasMatch: Bool { matchPrice != nil }

    /// Schlüssel nach `convertFromSnakeCase` (`item_id` → `itemId`).
    private enum CodingKeys: String, CodingKey {
        case id, itemID = "itemId", itemName, maxPrice, baselinePrice, createdAt, bestPrice, bestRetailer
        case bestObservedAt, matchPrice, matchRetailer, matchObservedAt, matchedAt, unread, paused
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        func price(_ key: CodingKeys) throws -> Decimal? {
            try values.decodeIfPresent(FlexibleNumber.self, forKey: key).map { PriceAlertText.cents($0.value) }
        }
        id = try values.decode(UUID.self, forKey: .id)
        itemID = try values.decode(String.self, forKey: .itemID)
        itemName = try values.decode(String.self, forKey: .itemName)
        maxPrice = try price(.maxPrice)
        baselinePrice = try price(.baselinePrice)
        createdAt = try values.decodeIfPresent(Date.self, forKey: .createdAt)
        bestPrice = try price(.bestPrice)
        bestRetailer = try values.decodeIfPresent(String.self, forKey: .bestRetailer)
        bestObservedAt = try values.decodeIfPresent(Date.self, forKey: .bestObservedAt)
        matchPrice = try price(.matchPrice)
        matchRetailer = try values.decodeIfPresent(String.self, forKey: .matchRetailer)
        matchObservedAt = try values.decodeIfPresent(Date.self, forKey: .matchObservedAt)
        matchedAt = try values.decodeIfPresent(Date.self, forKey: .matchedAt)
        unread = try values.decodeIfPresent(Bool.self, forKey: .unread) ?? false
        paused = try values.decodeIfPresent(Bool.self, forKey: .paused) ?? false
    }

    /// Antwort von `my_price_alerts` (JSON-Array).
    public static func decodeList(_ data: Data) throws -> [PriceAlert] {
        try PriceDecoding.makeDecoder().decode([PriceAlert].self, from: data)
    }
}

/// Neuer Alarm: nur `item_id`, `item_name` und optional `max_price` (mehr darf der Client nicht setzen).
public struct PriceAlertDraft: Encodable, Equatable, Sendable {
    public let itemID: String
    public let itemName: String
    public let maxPrice: Decimal?

    /// nil bei leerer oder zu langer ID (Server: 1–80 Zeichen) oder leerem Namen.
    public init?(itemID: String, itemName: String, maxPrice: Decimal? = nil) {
        let id = Self.normalizedItemID(itemID)
        let name = Self.clippedName(itemName)
        guard (1...80).contains(id.count), !name.isEmpty else { return nil }
        if let maxPrice, !PriceAlarm.isValidTarget(maxPrice) { return nil }
        self.itemID = id
        self.itemName = name
        self.maxPrice = maxPrice
    }

    /// Wie `shared_list_items.product_id`: Artikel-UUIDs klein (der Server prüft `^[0-9a-f]{8}-…`).
    public static func normalizedItemID(_ id: String) -> String {
        let trimmed = id.trimmingCharacters(in: .whitespacesAndNewlines)
        return isArticleID(trimmed) ? trimmed.lowercased() : trimmed
    }

    public static func isArticleID(_ id: String) -> Bool {
        UUID(uuidString: id) != nil
    }

    /// „Butter“ + „250 g“ → „Butter 250 g“ (so steht es auch in der Nachricht), höchstens 120 Zeichen.
    public static func itemName(name: String, packageSize: String) -> String {
        let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let size = packageSize.trimmingCharacters(in: .whitespacesAndNewlines)
        let combined = size.isEmpty || name.localizedCaseInsensitiveContains(size) ? name : "\(name) \(size)"
        return clippedName(combined)
    }

    static func clippedName(_ name: String) -> String {
        String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120))
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private enum CodingKeys: String, CodingKey {
        case itemID = "item_id", itemName = "item_name", maxPrice = "max_price"
    }

    public func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(itemID, forKey: .itemID)
        try values.encode(itemName, forKey: .itemName)
        // Ohne Wunschpreis fehlt die Spalte ganz (Server setzt den Ausgangspreis).
        try values.encodeIfPresent(maxPrice, forKey: .maxPrice)
    }
}

/// Texte für Alarme (deutsches Komma, kurzes Datum `03.12.26` am Preis).
public enum PriceAlertText {
    public static let invalidMaxPrice =
        "Bitte gib einen Wunschpreis größer als 0 und kleiner als 200 Euro ein (höchstens zwei Nachkommastellen)."
    public static let observationNote =
        "Preise sind Beobachtungen mit Datum, keine Live-Preise und keine Garantie."

    /// Wunschpreis aus der Eingabe („1,49“ oder „1.49“); nil bei ungültiger Eingabe.
    public static func parseMaxPrice(_ input: String) -> Decimal? {
        PriceAlarm.parseTarget(input)
    }

    /// Für das Eingabefeld: 1.5 → „1,50“.
    public static func inputText(_ value: Decimal) -> String {
        let cents = NSDecimalNumber(decimal: cents(value) * 100).intValue
        return "\(cents / 100),\(String(format: "%02d", cents % 100))"
    }

    /// Auf Cent gerundet (JSON-Zahlen kommen über Double).
    public static func cents(_ value: Decimal) -> Decimal {
        var input = value
        var rounded = Decimal()
        NSDecimalRound(&rounded, &input, 2, .plain)
        return rounded
    }

    public static func euro(_ value: Decimal) -> String {
        PriceFormatting.euro(cents(value))
    }

    public static func shortDate(_ value: Date) -> String {
        PriceFormatting.shortDate(value)
    }

    /// „höchstens 1,49 €“ (Wunschpreis) oder „günstiger als 1,59 €“ (Bestpreis beim Anlegen).
    public static func condition(maxPrice: Decimal?, baselinePrice: Decimal?) -> String? {
        if let maxPrice { return "höchstens \(euro(maxPrice))" }
        if let baselinePrice { return "günstiger als \(euro(baselinePrice))" }
        return nil
    }

    public static func condition(_ alert: PriceAlert) -> String? {
        condition(maxPrice: alert.maxPrice, baselinePrice: alert.baselinePrice)
    }

    /// „ab 1,59 €“, bei Basics mit Bezugsmenge „ab 1,59 € je 250 g“.
    public static func fromPrice(_ value: Decimal, reference: String? = nil) -> String {
        let reference = reference?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return reference.isEmpty ? "ab \(euro(value))" : "ab \(euro(value)) je \(reference)"
    }

    /// „1,59 €“ + „Lidl“ → „1,59 € bei Lidl“ (Markt, keine Datenquelle am Preis).
    public static func priceAt(_ price: String, retailer: String?) -> String {
        let retailer = retailer?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return retailer.isEmpty ? price : "\(price) bei \(retailer)"
    }

    /// Standard beim Anlegen ohne Wunschpreis.
    public static func defaultOption(todayBest: Decimal?, reference: String? = nil) -> String {
        guard let todayBest else { return "Melden, wenn es günstiger wird als heute" }
        return "Melden, wenn es günstiger wird als heute (\(fromPrice(todayBest, reference: reference)))"
    }

    /// Kurzer Satz für Screenreader und Nachrichten: „Treffer: 1,39 € bei Lidl, Stand 08.12.2026“.
    public static func matchSummary(_ alert: PriceAlert) -> String? {
        guard let price = alert.matchPrice else { return nil }
        var text = "Treffer: " + priceAt(euro(price), retailer: alert.matchRetailer)
        if let date = alert.matchObservedAt { text += ", Stand \(PriceFormatting.date(date))" }
        return text
    }
}

/// Fehler beim Laden und Ändern von Alarmen (Texte aus docs/PREISALARME.md).
public enum PriceAlertFailure: Error, Equatable, Sendable {
    case plusRequired, noPrice, duplicate, loginRequired, invalidMaxPrice, network, server, unavailable

    public var userMessage: String {
        switch self {
        case .plusRequired: "Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt."
        case .noPrice: "Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an."
        case .duplicate: "Für diesen Artikel hast du schon einen Alarm."
        case .loginRequired: "Bitte melde dich an, um Preisalarme zu nutzen."
        case .invalidMaxPrice: PriceAlertText.invalidMaxPrice
        case .network: "Keine Verbindung. Bitte prüfe dein Internet und versuche es erneut."
        case .server: "Das hat gerade nicht geklappt. Bitte versuche es später erneut."
        case .unavailable: "Preisalarme sind im Demo-Modus nicht verfügbar."
        }
    }

    /// Ob die App zusätzlich auf die Plus-Seite verlinkt.
    public var showsPlusLink: Bool { self == .plusRequired }

    /// PostgREST-Fehler (`message`, `code`, HTTP-Status) → Fehler der App.
    public static func failure(message: String, code: String? = nil, status: Int) -> PriceAlertFailure {
        let text = message.lowercased()
        if text.contains("plus_required") { return .plusRequired }
        if text.contains("no_price") { return .noPrice }
        if code == "23505" || text.contains("duplicate key") { return .duplicate }
        if text.contains("not authenticated") || status == 401 || status == 403 || code == "42501" || text.contains("jwt") {
            return .loginRequired
        }
        if code == "23514" { return .invalidMaxPrice }
        return .server
    }
}

/// Aufrufe für Preisalarme mit dem Token des angemeldeten Nutzers.
public protocol PriceAlertServicing: Sendable {
    func loadAlerts() async throws -> [PriceAlert]
    func createAlert(_ draft: PriceAlertDraft) async throws
    /// nil = wieder „günstiger als heute“ (nur möglich, wenn es beim Anlegen einen Preis gab).
    func updateMaxPrice(alertID: UUID, maxPrice: Decimal?) async throws
    func markSeen(_ alerts: [PriceAlert]) async throws
    func deleteAlert(id: UUID) async throws
    /// Vorbereitet: Gerät für Push anmelden (`p_platform` `apns` auf dem iPhone).
    func registerPushToken(_ token: String, platform: String) async throws
}
