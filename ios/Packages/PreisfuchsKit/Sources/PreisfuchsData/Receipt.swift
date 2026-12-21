import Foundation
import PreisfuchsDomain

/// Kassenbon-Scan: Daten der Server-RPCs `receipt_preview` und `submit_receipt` (docs/KASSENBON.md).

/// Ketten, die der Nutzer für einen Bon wählen kann (`retailers.id`), wie in Web und Android. Netto ist ein
/// Eintrag für beide Firmen (`netto`); die Firma kommt vom Bon, aus „Welcher Netto?“ oder der Filiale (`ReceiptNetto`).
public enum ReceiptChain: String, CaseIterable, Identifiable, Sendable {
    case lidl
    case aldiSued = "aldi_sued"
    case aldiNord = "aldi_nord"
    case rewe, edeka, kaufland, penny
    case netto
    case norma
    case combi

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .lidl: "Lidl"
        case .aldiSued: "Aldi Süd"
        case .aldiNord: "Aldi Nord"
        case .rewe: "Rewe"
        case .edeka: "Edeka"
        case .kaufland: "Kaufland"
        case .penny: "Penny"
        case .netto: "Netto"
        case .norma: "Norma"
        case .combi: "Combi"
        }
    }

    /// Anzeigename für eine `retailers.id`, auch für Ketten außerhalb der Auswahl (z. B. `globus`).
    public static func displayName(for retailerID: String) -> String {
        if let chain = ReceiptChain(rawValue: retailerID) { return chain.title }
        if ReceiptNetto.isMember(retailerID) { return ReceiptNetto.memberTitle(retailerID) }
        let others = ["globus": "Globus", "marktkauf": "Marktkauf",
                      "nahkauf": "nahkauf", "tegut": "tegut", "famila": "famila", "hit": "HIT"]
        return others[retailerID] ?? retailerID
    }
}

/// Filiale für den Bon mit ihrem Händler (`stores.retailer_id`). Bei Netto bestimmt die gewählte Filiale die Firma.
public struct ReceiptStore: Decodable, Identifiable, Equatable, Sendable {
    public let store: ReportStore
    public let retailerID: String

    public var id: UUID { store.id }
    public var label: String { store.label }

    public init(store: ReportStore, retailerID: String) {
        self.store = store
        self.retailerID = retailerID
    }

    enum CodingKeys: String, CodingKey {
        case retailerID = "retailer_id"
    }

    /// Eine Zeile aus `stores` mit `id,name,street,postcode,city,is_active,retailer_id`.
    public init(from decoder: Decoder) throws {
        store = try ReportStore(from: decoder)
        retailerID = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .retailerID)
    }
}

public struct ReceiptCandidate: Decodable, Equatable, Identifiable, Sendable {
    public let articleID: UUID
    public let name: String
    public let brandName: String?
    public let packageSize: String?
    public let score: Double
    public let source: String

    public var id: UUID { articleID }

    public init(articleID: UUID, name: String, brandName: String? = nil, packageSize: String? = nil,
                score: Double, source: String) {
        self.articleID = articleID
        self.name = name
        self.brandName = brandName
        self.packageSize = packageSize
        self.score = score
        self.source = source
    }

    /// Bestätigte Zuordnung dieser Kette oder Ähnlichkeit ab 0,6 → vorauswählen.
    public var isPreselectable: Bool { source == "alias" || score >= 0.6 }

    /// „Milbona Butter · 250 g“
    public var label: String {
        let title = [brandName, name].compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: " ")
        guard let size = packageSize?.trimmingCharacters(in: .whitespaces), !size.isEmpty else { return title }
        return "\(title) · \(size)"
    }

    enum CodingKeys: String, CodingKey {
        case articleID = "article_id", name, brandName = "brand_name", packageSize = "package_size", score, source
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        articleID = try values.decode(UUID.self, forKey: .articleID)
        name = try values.decode(String.self, forKey: .name)
        brandName = try values.decodeIfPresent(String.self, forKey: .brandName)
        packageSize = try values.decodeIfPresent(String.self, forKey: .packageSize)
        let score = try values.decodeIfPresent(FlexibleNumber.self, forKey: .score)?.value ?? 0
        self.score = NSDecimalNumber(decimal: score).doubleValue
        source = try values.decodeIfPresent(String.self, forKey: .source) ?? "match"
    }
}

public struct ReceiptPreviewItem: Decodable, Equatable, Sendable {
    public let lineText: String
    public let name: String
    /// Stückzahl oder bei Wiegeware das Gewicht in kg.
    public let quantity: Decimal
    /// Preis je Stück bzw. je kg vor Rabatt.
    public let unitPrice: Decimal
    public let total: Decimal
    public let discount: Decimal
    public let discountText: String?
    public let isWeighed: Bool
    public let candidates: [ReceiptCandidate]

    public init(lineText: String, name: String, quantity: Decimal = 1, unitPrice: Decimal, total: Decimal? = nil,
                discount: Decimal = 0, discountText: String? = nil, isWeighed: Bool = false,
                candidates: [ReceiptCandidate] = []) {
        self.lineText = lineText
        self.name = name
        self.quantity = quantity
        self.unitPrice = unitPrice
        self.total = total ?? ReceiptValidation.rounded(quantity * unitPrice, scale: 2)
        self.discount = discount
        self.discountText = discountText
        self.isWeighed = isWeighed
        self.candidates = candidates
    }

    /// Bester Vorschlag, wenn er sicher genug ist (`ReceiptCandidate.isPreselectable`).
    public var preselected: ReceiptCandidate? {
        candidates.first.flatMap { $0.isPreselectable ? $0 : nil }
    }

    enum CodingKeys: String, CodingKey {
        case lineText = "line_text", name, quantity, unitPrice = "unit_price", total, discount
        case discountText = "discount_text", isWeighed = "is_weighed", candidates
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        name = try values.decode(String.self, forKey: .name)
        lineText = try values.decodeIfPresent(String.self, forKey: .lineText) ?? name
        isWeighed = try values.decodeIfPresent(Bool.self, forKey: .isWeighed) ?? false
        let quantity = try values.decodeIfPresent(FlexibleNumber.self, forKey: .quantity)?.value ?? 1
        self.quantity = ReceiptValidation.rounded(quantity, scale: 3)
        unitPrice = ReceiptValidation.rounded(try values.decode(FlexibleNumber.self, forKey: .unitPrice).value, scale: 2)
        let total = try values.decodeIfPresent(FlexibleNumber.self, forKey: .total)?.value
        self.total = ReceiptValidation.rounded(total ?? self.quantity * unitPrice, scale: 2)
        discount = ReceiptValidation.rounded(try values.decodeIfPresent(FlexibleNumber.self, forKey: .discount)?.value ?? 0, scale: 2)
        discountText = try values.decodeIfPresent(String.self, forKey: .discountText)
        candidates = try values.decodeIfPresent([ReceiptCandidate].self, forKey: .candidates) ?? []
    }
}

public struct ReceiptSkippedLine: Decodable, Equatable, Sendable {
    public let lineText: String
    public let reason: String

    public init(lineText: String, reason: String) {
        self.lineText = lineText
        self.reason = reason
    }

    enum CodingKeys: String, CodingKey {
        case lineText = "line_text", reason
    }

    /// Kurzer deutscher Grund für „Nicht übernommen“.
    public var reasonText: String {
        switch reason {
        case "total", "after_total": "Summe"
        case "deposit": "Pfand"
        case "meta": "Zahlung oder Kopfzeile"
        case "date": "Datum"
        case "address": "Adresse"
        case "header": "Kettenname"
        case "discount": "Rabatt"
        case "storno": "Storno"
        case "price_out_of_range": "Preis zu hoch"
        default: "nicht erkannt"
        }
    }
}

/// Antwort von `receipt_preview`.
public struct ReceiptPreview: Decodable, Equatable, Sendable {
    public let retailerID: String?
    public let retailerHint: String?
    /// JJJJ-MM-TT oder nil.
    public let purchasedOn: String?
    public let items: [ReceiptPreviewItem]
    public let skipped: [ReceiptSkippedLine]

    public init(retailerID: String?, retailerHint: String?, purchasedOn: String?,
                items: [ReceiptPreviewItem], skipped: [ReceiptSkippedLine] = []) {
        self.retailerID = retailerID
        self.retailerHint = retailerHint
        self.purchasedOn = purchasedOn
        self.items = items
        self.skipped = skipped
    }

    enum CodingKeys: String, CodingKey {
        case retailerID = "retailer_id", retailerHint = "retailer_hint", purchasedOn = "purchased_on", items, skipped
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        retailerID = try values.decodeIfPresent(String.self, forKey: .retailerID)
        retailerHint = try values.decodeIfPresent(String.self, forKey: .retailerHint)
        purchasedOn = try values.decodeIfPresent(String.self, forKey: .purchasedOn)
        items = try values.decodeIfPresent([ReceiptPreviewItem].self, forKey: .items) ?? []
        skipped = try values.decodeIfPresent([ReceiptSkippedLine].self, forKey: .skipped) ?? []
    }

    /// Erkannte Kette, die es bei Korblo (noch) nicht gibt, z. B. `dm` oder `rossmann`.
    public var isUnsupportedChain: Bool {
        retailerID == nil && !(retailerHint ?? "").isEmpty
    }
}

/// Eine Position für `submit_receipt`.
public struct ReceiptSubmitItem: Encodable, Equatable, Sendable {
    public let lineText: String
    public let name: String
    public let quantity: Decimal
    public let unitPrice: Decimal
    public let discount: Decimal?
    public let discountText: String?
    public let isWeighed: Bool
    public let articleID: UUID?

    public init(item: ReceiptPreviewItem, articleID: UUID?) {
        name = ReceiptValidation.clipped(item.name)
        lineText = ReceiptValidation.clipped(item.lineText)
        quantity = ReceiptValidation.rounded(item.quantity, scale: item.isWeighed ? 3 : 0)
        unitPrice = ReceiptValidation.rounded(item.unitPrice, scale: 2)
        let discount = ReceiptValidation.rounded(item.discount, scale: 2)
        // Ein unplausibler Rabatt würde den ganzen Bon ablehnen; der Server übernimmt Rabatte ohnehin nicht.
        if discount > 0, discount < quantity * unitPrice {
            self.discount = discount
            discountText = item.discountText.map { ReceiptValidation.clipped($0) }
        } else {
            self.discount = nil
            discountText = nil
        }
        isWeighed = item.isWeighed
        self.articleID = articleID
    }

    enum CodingKeys: String, CodingKey {
        case lineText = "line_text", name, quantity, unitPrice = "unit_price", discount
        case discountText = "discount_text", isWeighed = "is_weighed", articleID = "article_id"
    }

    public func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(lineText, forKey: .lineText)
        try values.encode(name, forKey: .name)
        try values.encode(quantity, forKey: .quantity)
        try values.encode(unitPrice, forKey: .unitPrice)
        try values.encodeIfPresent(discount, forKey: .discount)
        try values.encodeIfPresent(discountText, forKey: .discountText)
        try values.encode(isWeighed, forKey: .isWeighed)
        try values.encodeIfPresent(articleID?.uuidString.lowercased(), forKey: .articleID)
    }
}

/// Inhalt von `p_receipt` für `submit_receipt`.
public struct ReceiptSubmission: Encodable, Equatable, Sendable {
    public let retailerID: String
    public let storeID: UUID?
    public let purchasedOn: String
    public let photoPath: String
    public let items: [ReceiptSubmitItem]

    public init(retailerID: String, storeID: UUID?, purchasedOn: String, photoPath: String,
                items: [ReceiptSubmitItem], now: Date = .now) throws {
        // Bei Netto immer die Firma (`netto_md`/`netto_dansk`), nie die Kette.
        guard !retailerID.trimmingCharacters(in: .whitespaces).isEmpty, retailerID != ReceiptNetto.chainID else {
            throw ReceiptFailure.invalidField("retailer_id")
        }
        guard ReceiptValidation.isAllowedPurchaseDate(purchasedOn, now: now) else {
            throw ReceiptFailure.invalidField("purchased_on")
        }
        guard ProductFeedbackValidation.isValidPhotoPath(photoPath) else { throw ReceiptFailure.photoRequired }
        guard (1...ReceiptValidation.maxItems).contains(items.count) else { throw ReceiptFailure.invalidField("items") }
        self.retailerID = retailerID
        self.storeID = storeID
        self.purchasedOn = purchasedOn
        self.photoPath = photoPath
        self.items = items
    }

    enum CodingKeys: String, CodingKey {
        case retailerID = "retailer_id", storeID = "store_id", purchasedOn = "purchased_on"
        case photoPath = "photo_path", items
    }

    public func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(retailerID, forKey: .retailerID)
        try values.encodeIfPresent(storeID?.uuidString.lowercased(), forKey: .storeID)
        try values.encode(purchasedOn, forKey: .purchasedOn)
        try values.encode(photoPath, forKey: .photoPath)
        try values.encode(items, forKey: .items)
    }
}

public enum ReceiptValidation {
    public static let maxItems = 100
    public static let maxTextLength = 200
    public static let maxPhotoBytes = 3_000_000
    public static let purchasePastDays = 30

    /// Kaufdatum JJJJ-MM-TT: nicht nach heute und höchstens 30 Tage alt (deutsche Zeit).
    public static func isAllowedPurchaseDate(_ value: String, now: Date = .now) -> Bool {
        guard let date = LocalDate(string: value), date.description == value else { return false }
        let calendar = Calendar.preisfuchs
        guard let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: now),
                                                 to: date.startOfDay(in: calendar)).day else { return false }
        return (-purchasePastDays...0).contains(days)
    }

    /// Bereich für den Datumswähler: von vor 30 Tagen bis heute.
    public static func purchaseDateRange(now: Date = .now) -> ClosedRange<Date> {
        let calendar = Calendar.preisfuchs
        let today = calendar.startOfDay(for: now)
        let start = calendar.date(byAdding: .day, value: -purchasePastDays, to: today) ?? today
        let tomorrow = calendar.date(byAdding: .day, value: 1, to: today) ?? today
        return start...max(start, tomorrow.addingTimeInterval(-1))
    }

    public static func rounded(_ value: Decimal, scale: Int) -> Decimal {
        var original = value
        var result = Decimal()
        NSDecimalRound(&result, &original, scale, .plain)
        return result
    }

    /// Text auf höchstens 200 Unicode-Skalare gekürzt (Postgres `char_length`).
    public static func clipped(_ value: String) -> String {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return String(String.UnicodeScalarView(trimmed.unicodeScalars.prefix(maxTextLength)))
    }
}

public protocol ReceiptServicing: Sendable {
    /// `receipt_preview`: liest nur, speichert nichts.
    func previewReceipt(lines: [String], retailerID: String?) async throws -> ReceiptPreview
    /// Lädt das Foto (JPEG) in `receipt-photos/<uid>/<uuid>.jpg` und gibt den Pfad zurück.
    func uploadReceiptPhoto(_ jpeg: Data) async throws -> String
    /// `submit_receipt` → Bon-ID.
    func submitReceipt(_ submission: ReceiptSubmission) async throws -> UUID
    /// Aktive Filialen dieser Händler (für `store_id`, mit Händler), höchstens `ReportStoreSearch.limit`.
    /// Bei Netto ohne gewählte Firma beide Firmen (`ReceiptNetto.storeRetailerIDs`).
    func searchReceiptStores(retailerIDs: [String], matching query: String) async throws -> [ReceiptStore]
}

public enum ReceiptFailure: Error, Equatable, Sendable {
    case loginRequired, rateLimited, duplicate, photoRequired, photoMissing, photoTooLarge
    case noText, network, server, unavailable
    case invalidField(String)

    public static let successMessage = "Danke! Wir prüfen deinen Bon. Die Preise erscheinen nach der Prüfung."

    public var userMessage: String {
        switch self {
        case .loginRequired: "Bitte melde dich an, um einen Kassenbon zu senden."
        case .rateLimited: "Du hast heute schon viele Bons geschickt. Bitte versuche es morgen erneut."
        case .duplicate: "Diesen Bon hast du schon gesendet. Danke!"
        case .photoRequired: "Bitte füge ein Foto vom Bon hinzu."
        case .photoMissing: "Das Foto ist nicht angekommen. Bitte versuche es erneut."
        case .photoTooLarge: "Das Foto ist zu groß (höchstens 3 MB). Bitte versuche es erneut."
        case .noText: "Auf dem Foto wurde kein lesbarer Bontext gefunden. Bitte versuche ein schärferes Foto."
        case .network: "Keine Verbindung. Prüfe dein Internet und versuche es erneut."
        case .server: "Der Bon konnte gerade nicht gesendet werden. Bitte versuche es später."
        case .unavailable: "Der Kassenbon-Scan ist im Demo-Modus nicht verfügbar."
        case .invalidField(let field): Self.fieldMessage(field)
        }
    }

    private static func fieldMessage(_ field: String) -> String {
        switch field {
        case "purchased_on": return "Das Kaufdatum muss in den letzten 30 Tagen liegen und darf nicht in der Zukunft sein."
        case "retailer_id", "store_id": return "Bitte wähle den Markt aus."
        case "items": return "Bitte behalte mindestens eine Position (höchstens 100)."
        case "lines": return ReceiptFailure.noText.userMessage
        case "photo_path": return ReceiptFailure.photoRequired.userMessage
        default: break
        }
        if let (position, label) = itemPosition(for: field) {
            if let label {
                return "Bitte prüfe Position \(position) (\(label))."
            }
            return "Bitte prüfe Position \(position)."
        }
        return "Der Bon konnte gerade nicht gesendet werden. Bitte versuche es später."
    }

    public var invalidItemPosition: (position: Int, label: String?)? {
        guard case .invalidField(let field) = self else { return nil }
        return Self.itemPosition(for: field)
    }

    private static func itemPosition(for field: String) -> (position: Int, label: String?)? {
        let parts = field.split(separator: ".")
        guard parts.count >= 2, parts[0] == "items", let position = Int(parts[1]) else { return nil }
        let labels: [Substring: String] = ["unit_price": "Preis", "quantity": "Menge", "discount": "Rabatt",
                                           "article_id": "Artikel", "name": "Name"]
        return (position, parts.count >= 3 ? labels[parts[2]] : nil)
    }

    /// PostgREST gibt `raise exception` als `{"message": "..."}` zurück.
    public static func failure(forMessage message: String) -> ReceiptFailure {
        let prefix = "invalid_field:"
        if message.hasPrefix(prefix) { return .invalidField(String(message.dropFirst(prefix.count))) }
        switch message {
        case "login_required": return .loginRequired
        case "rate_limited": return .rateLimited
        case "duplicate": return .duplicate
        case "photo_required": return .photoRequired
        case "photo_missing": return .photoMissing
        default: return .server
        }
    }
}

/// Eine Position in der Prüfansicht: gewählter Katalogartikel und ob sie mitgeschickt wird.
public struct ReceiptReviewRow: Identifiable, Equatable, Sendable {
    /// Stelle in der Vorschau (0…n-1).
    public let id: Int
    public let item: ReceiptPreviewItem
    public var articleID: UUID?
    public var articleLabel: String?
    public var isIncluded: Bool

    public init(id: Int, item: ReceiptPreviewItem) {
        self.id = id
        self.item = item
        let best = item.preselected
        articleID = best?.articleID
        articleLabel = best?.label
        isIncluded = true
    }
}

public enum ReceiptReview {
    public static func rows(for preview: ReceiptPreview) -> [ReceiptReviewRow] {
        preview.items.enumerated().map { ReceiptReviewRow(id: $0.offset, item: $0.element) }
    }

    /// Mitgeschickte Positionen in Bon-Reihenfolge; ohne Artikel bleiben sie als Beleg dabei.
    public static func submitItems(_ rows: [ReceiptReviewRow]) -> [ReceiptSubmitItem] {
        rows.filter(\.isIncluded).map { ReceiptSubmitItem(item: $0.item, articleID: $0.articleID) }
    }

    /// Erster Grund, warum noch nicht gesendet werden kann; nil = alles bereit.
    public static func problem(retailerID: String?, purchasedOn: String, rows: [ReceiptReviewRow],
                               now: Date = .now) -> String? {
        if retailerID == nil { return "Bitte wähle den Markt aus." }
        if retailerID == ReceiptNetto.chainID { return ReceiptNetto.memberProblem }
        if !ReceiptValidation.isAllowedPurchaseDate(purchasedOn, now: now) {
            return ReceiptFailure.invalidField("purchased_on").userMessage
        }
        let included = rows.filter(\.isIncluded)
        if included.isEmpty || included.count > ReceiptValidation.maxItems {
            return ReceiptFailure.invalidField("items").userMessage
        }
        if !included.contains(where: { $0.articleID != nil }) {
            return "Ordne mindestens einer Position einen Artikel zu."
        }
        return nil
    }
}
