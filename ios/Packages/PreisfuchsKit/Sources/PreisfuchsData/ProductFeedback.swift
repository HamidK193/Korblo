import Foundation
import PreisfuchsDomain

/// Kinds of "Korrektur melden / Vorschlag senden" (docs/KORREKTUREN.md).
public enum ProductFeedbackKind: String, CaseIterable, Identifiable, Sendable {
    case price
    case offerEnded = "offer_ended"
    case offerEndDate = "offer_end_date"
    case name, package, image, category, other

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .price: "Preis stimmt nicht"
        case .offerEnded: "Angebot ist vorbei"
        case .offerEndDate: "Angebot gilt bis …"
        case .name: "Name oder Marke falsch"
        case .package: "Packungsgröße falsch"
        case .image: "Bild passt nicht"
        case .category: "Falsche Kategorie"
        case .other: "Vorschlag oder Sonstiges"
        }
    }

    /// Only meaningful on an offer price; the report carries that price row's observation id.
    public var needsOffer: Bool { self == .offerEnded || self == .offerEndDate }

    /// Placeholder for the free-text suggestion, nil when the kind has none.
    public var suggestionLabel: String? {
        switch self {
        case .name: "Richtiger Name oder Marke"
        case .package: "Richtige Packungsgröße, z. B. 500 g"
        case .category: "Richtige Kategorie"
        default: nil
        }
    }
}

public extension PriceObservation {
    /// Any price with an offer type other than the regular shelf price.
    var isOfferPrice: Bool {
        guard let type = offerType?.trimmingCharacters(in: .whitespaces).lowercased(), !type.isEmpty else { return false }
        return type != "regular"
    }
}

public enum ProductFeedbackValidation {
    public static let maxPhotoBytes = 3_000_000
    public static let maxMessageLength = 1000
    public static let maxTextLength = 200
    public static let datePastDays = 30
    public static let dateFutureDays = 120

    /// Decimal input like "1,79": above 0 and below 1000 Euro, at most two decimals.
    public static func price(_ input: String) -> Decimal? {
        let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        let parts = value.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...2).contains(parts.count), (1...3).contains(parts[0].utf8.count),
              parts.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy { (48...57).contains($0) } }),
              parts.count == 1 || (1...2).contains(parts[1].utf8.count),
              let price = Decimal(string: value, locale: Locale(identifier: "en_US_POSIX")),
              isAllowedPrice(price) else { return nil }
        return price
    }

    public static func isAllowedPrice(_ price: Decimal) -> Bool {
        var original = price
        var rounded = Decimal()
        NSDecimalRound(&rounded, &original, 2, .plain)
        return price > 0 && price < 1000 && rounded == price
    }

    /// ISO day (YYYY-MM-DD) at most 30 days back and 120 days ahead of today in Germany.
    public static func isAllowedDate(_ value: String, now: Date = .now) -> Bool {
        guard let date = LocalDate(string: value), date.description == value else { return false }
        let calendar = Calendar.preisfuchs
        guard let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: now),
                                                 to: date.startOfDay(in: calendar)).day else { return false }
        return (-datePastDays...dateFutureDays).contains(days)
    }

    /// Range for a date picker; the end is the last second of the last allowed day.
    public static func dateRange(now: Date = .now) -> ClosedRange<Date> {
        let calendar = Calendar.preisfuchs
        let today = calendar.startOfDay(for: now)
        let start = calendar.date(byAdding: .day, value: -datePastDays, to: today) ?? today
        let afterEnd = calendar.date(byAdding: .day, value: dateFutureDays + 1, to: today) ?? today
        return start...max(start, afterEnd.addingTimeInterval(-1))
    }

    /// Storage path `<auth uid>/<uuid>.<ext>`; auth.uid() compares as lowercase text.
    public static func photoPath(userID: UUID, fileID: UUID, fileExtension: String) -> String {
        "\(userID.uuidString.lowercased())/\(fileID.uuidString.lowercased()).\(fileExtension)"
    }

    public static func isValidPhotoPath(_ path: String) -> Bool {
        let parts = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 2, UUID(uuidString: parts[0]) != nil, parts[0] == parts[0].lowercased() else { return false }
        let file = parts[1].split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        return file.count == 2 && UUID(uuidString: file[0]) != nil && file[0] == file[0].lowercased()
            && ["jpg", "png", "webp"].contains(file[1])
    }

    /// Trimmed text or nil when empty; Postgres counts characters as Unicode scalars.
    static func text(_ value: String?, field: String, max: Int) throws -> String? {
        guard let value = value?.trimmingCharacters(in: .whitespacesAndNewlines), !value.isEmpty else { return nil }
        guard value.unicodeScalars.count <= max else { throw ProductFeedbackFailure.invalidField(field) }
        return value
    }
}

/// User input before an optional photo is uploaded.
public struct ProductFeedbackDraft: Equatable, Sendable {
    public var kind: ProductFeedbackKind
    public var productRef: String
    public var productName: String
    public var articleID: UUID?
    public var observationID: UUID?
    public var gtin: String?
    public var retailerName: String?
    public var message: String?
    public var suggestedText: String?
    public var suggestedPrice: Decimal?
    public var suggestedDate: String?

    public init(kind: ProductFeedbackKind, productRef: String, productName: String,
                articleID: UUID? = nil, observationID: UUID? = nil, gtin: String? = nil,
                retailerName: String? = nil, message: String? = nil, suggestedText: String? = nil,
                suggestedPrice: Decimal? = nil, suggestedDate: String? = nil) {
        self.kind = kind
        self.productRef = productRef
        self.productName = productName
        self.articleID = articleID
        self.observationID = observationID
        self.gtin = gtin
        self.retailerName = retailerName
        self.message = message
        self.suggestedText = suggestedText
        self.suggestedPrice = suggestedPrice
        self.suggestedDate = suggestedDate
    }

    public func payload(photoPath: String?, now: Date = .now) throws -> ProductFeedbackPayload {
        try ProductFeedbackPayload(draft: self, photoPath: photoPath, now: now)
    }

    /// Checks the draft before upload; a photo counts as content.
    public func validate(hasPhoto: Bool, now: Date = .now) throws {
        let path = hasPhoto ? ProductFeedbackValidation.photoPath(userID: UUID(), fileID: UUID(), fileExtension: "jpg") : nil
        _ = try payload(photoPath: path, now: now)
    }
}

/// Body for `POST /rest/v1/rpc/send_product_feedback`; empty fields are left out.
public struct ProductFeedbackPayload: Encodable, Equatable, Sendable {
    public let kind: ProductFeedbackKind
    public let productRef: String
    public let productName: String
    public let articleID: UUID?
    public let observationID: UUID?
    public let gtin: String?
    public let retailerName: String?
    public let message: String?
    public let suggestedText: String?
    public let suggestedPrice: Decimal?
    public let suggestedDate: String?
    public let photoPath: String?

    init(draft: ProductFeedbackDraft, photoPath: String?, now: Date) throws {
        typealias Rules = ProductFeedbackValidation
        let limit = Rules.maxTextLength
        guard let productRef = try Rules.text(draft.productRef, field: "product_ref", max: limit) else {
            throw ProductFeedbackFailure.invalidField("product_ref")
        }
        guard let productName = try Rules.text(draft.productName, field: "product_name", max: limit) else {
            throw ProductFeedbackFailure.invalidField("product_name")
        }
        let gtin = try Rules.text(draft.gtin, field: "gtin", max: 14)
        if let gtin, gtin.utf8.count < 8 || !gtin.utf8.allSatisfy({ (48...57).contains($0) }) {
            throw ProductFeedbackFailure.invalidField("gtin")
        }
        let retailerName = try Rules.text(draft.retailerName, field: "retailer_name", max: limit)
        let message = try Rules.text(draft.message, field: "message", max: Rules.maxMessageLength)
        let suggestedText = try Rules.text(draft.suggestedText, field: "suggested_text", max: limit)
        if let price = draft.suggestedPrice, !Rules.isAllowedPrice(price) {
            throw ProductFeedbackFailure.invalidField("suggested_price")
        }
        if let date = draft.suggestedDate {
            guard draft.kind == .offerEndDate, Rules.isAllowedDate(date, now: now) else {
                throw ProductFeedbackFailure.invalidField("suggested_date")
            }
        } else if draft.kind == .offerEndDate {
            throw ProductFeedbackFailure.invalidField("suggested_date")
        }
        if let photoPath, !Rules.isValidPhotoPath(photoPath) {
            throw ProductFeedbackFailure.invalidField("photo_path")
        }
        if draft.kind.needsOffer {
            guard draft.observationID != nil else { throw ProductFeedbackFailure.invalidField("observation_id") }
        } else if message == nil, suggestedText == nil, draft.suggestedPrice == nil, photoPath == nil {
            throw ProductFeedbackFailure.missingContent
        }
        self.kind = draft.kind
        self.productRef = productRef
        self.productName = productName
        self.articleID = draft.articleID
        self.observationID = draft.observationID
        self.gtin = gtin
        self.retailerName = retailerName
        self.message = message
        self.suggestedText = suggestedText
        self.suggestedPrice = draft.suggestedPrice
        self.suggestedDate = draft.suggestedDate
        self.photoPath = photoPath
    }

    enum CodingKeys: String, CodingKey {
        case kind = "p_kind", productRef = "p_product_ref", productName = "p_product_name"
        case articleID = "p_article_id", observationID = "p_observation_id", gtin = "p_gtin"
        case retailerName = "p_retailer_name", message = "p_message", suggestedText = "p_suggested_text"
        case suggestedPrice = "p_suggested_price", suggestedDate = "p_suggested_date", photoPath = "p_photo_path"
    }

    public func encode(to encoder: Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(kind.rawValue, forKey: .kind)
        try values.encode(productRef, forKey: .productRef)
        try values.encode(productName, forKey: .productName)
        try values.encodeIfPresent(articleID, forKey: .articleID)
        try values.encodeIfPresent(observationID, forKey: .observationID)
        try values.encodeIfPresent(gtin, forKey: .gtin)
        try values.encodeIfPresent(retailerName, forKey: .retailerName)
        try values.encodeIfPresent(message, forKey: .message)
        try values.encodeIfPresent(suggestedText, forKey: .suggestedText)
        try values.encodeIfPresent(suggestedPrice, forKey: .suggestedPrice)
        try values.encodeIfPresent(suggestedDate, forKey: .suggestedDate)
        try values.encodeIfPresent(photoPath, forKey: .photoPath)
    }
}

/// Optional proof photo, already re-encoded by the app (max. 3 MB).
public struct ProductFeedbackPhoto: Equatable, Sendable {
    public let data: Data
    public let contentType: String
    public let fileExtension: String

    public init(data: Data, contentType: String) throws {
        let extensions = ["image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"]
        guard let fileExtension = extensions[contentType], !data.isEmpty else {
            throw ProductFeedbackFailure.invalidField("photo")
        }
        guard data.count <= ProductFeedbackValidation.maxPhotoBytes else { throw ProductFeedbackFailure.photoTooLarge }
        self.data = data
        self.contentType = contentType
        self.fileExtension = fileExtension
    }
}

public struct ProductFeedbackReceipt: Decodable, Equatable, Sendable {
    public let id: UUID
    public let status: String
    public let createdAt: String

    enum CodingKeys: String, CodingKey {
        case id, status
        case createdAt = "created_at"
    }
}

public protocol ProductFeedbackServicing: Sendable {
    func send(_ draft: ProductFeedbackDraft, photo: ProductFeedbackPhoto?) async throws -> ProductFeedbackReceipt
}

public enum ProductFeedbackFailure: Error, Equatable, Sendable {
    case loginRequired, missingContent, photoTooLarge, photoUpload, duplicate, rateLimited
    case network, server, unavailable
    case invalidField(String)

    public var userMessage: String {
        switch self {
        case .loginRequired: "Bitte melde dich mit deinem E-Mail-Code an. Deine Sitzung kann abgelaufen sein."
        case .missingContent: "Bitte schreib eine Nachricht, gib einen Vorschlag an oder füge ein Foto hinzu."
        case .photoTooLarge: "Das Foto ist zu groß (höchstens 3 MB). Bitte wähle ein anderes Foto."
        case .photoUpload: "Das Foto konnte nicht hochgeladen werden. Bitte versuche es erneut oder sende ohne Foto."
        case .duplicate: "Diese Meldung hast du in der letzten Stunde schon gesendet."
        case .rateLimited: "Zu viele Meldungen in kurzer Zeit. Bitte versuche es später erneut."
        case .network: "Keine Verbindung. Prüfe dein Internet und versuche es erneut."
        case .server: "Die Meldung konnte nicht gesendet werden. Bitte versuche es später erneut."
        case .unavailable: "Meldungen sind im Demo-Modus nicht verfügbar."
        case .invalidField(let field):
            switch field {
            case "suggested_price": "Bitte gib einen Preis über 0 und unter 1.000 Euro mit höchstens zwei Nachkommastellen ein."
            case "suggested_date": "Bitte wähle ein Datum, das höchstens 30 Tage zurück und höchstens 120 Tage voraus liegt."
            case "message": "Die Nachricht darf höchstens 1.000 Zeichen lang sein."
            case "suggested_text": "Der Vorschlag darf höchstens 200 Zeichen lang sein."
            case "observation_id": "Bitte wähle das Angebot, um das es geht."
            case "photo", "photo_path": "Das Foto konnte nicht verwendet werden. Bitte wähle ein anderes Foto."
            case "kind": "Bitte wähle, was du melden möchtest."
            default: "Bitte prüfe deine Angaben und versuche es erneut."
            }
        }
    }
}
