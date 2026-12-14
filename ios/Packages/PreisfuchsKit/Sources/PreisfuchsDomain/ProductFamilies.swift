import Foundation

/// Gleiche Produkte zusammenführen (`family_key`, z. B. „saskia:still wasser“): gleicher Schlüssel und
/// gleiche Größe = Dublette mit anderem Barcode, andere Größe = „Andere Größen“.
/// Gleiche Regeln wie web/src/families.ts und mobile/src/lib/families.ts.
public enum ProductFamilies {
    /// Größenschlüssel: Menge + Einheit der Packung („1500 ml“), sonst der normalisierte Text
    /// („1,5 l“ → „1.5l“); nil ohne jede Angabe.
    public static func sizeKey(total: Decimal?, unit: String?, packageSize: String?) -> String? {
        if let total, total > 0, let unit = normalizedUnit(unit) {
            return "\(plain(total)) \(unit)"
        }
        let text = String((packageSize ?? "").lowercased().filter { !$0.isWhitespace })
            .replacingOccurrences(of: ",", with: ".")
        return text.isEmpty ? nil : text
    }

    /// Anzeige der Größe: „1,5 l“, „330 ml“, „8 × 100 g“; ohne Packung der Text aus dem Katalog.
    public static func sizeLabel(total: Decimal?, unit: String?, count: Decimal? = nil, amount: Decimal? = nil,
                                 packageSize: String?) -> String {
        guard let total, total > 0, let unit = normalizedUnit(unit) else {
            let text = (packageSize ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return text.isEmpty ? "Größe unbekannt" : text
        }
        if let count, count > 1, let amount, amount > 0 {
            return "\(german(count)) × \(amountLabel(amount, unit: unit))"
        }
        return amountLabel(total, unit: unit)
    }

    public struct Info: Sendable {
        public let familyKey: String?
        public let sizeKey: String?
        public let hasPrice: Bool
        public let hasImage: Bool

        public init(familyKey: String?, sizeKey: String?, hasPrice: Bool, hasImage: Bool) {
            self.familyKey = familyKey
            self.sizeKey = sizeKey
            self.hasPrice = hasPrice
            self.hasImage = hasImage
        }
    }

    /// Dubletten (gleiche Familie, gleiche Größe) einer geladenen Liste als eine Zeile, an der Stelle des
    /// ersten Treffers. Gezeigt wird der Artikel mit Preis, dann mit Bild, sonst der erste.
    /// Ohne Familie oder ohne Größe wird nie zusammengeführt.
    public static func mergeDuplicates<Item>(_ items: [Item], info: (Item) -> Info) -> [Item] {
        var result: [Item] = []
        var slots: [String: (index: Int, rank: Int)] = [:]
        for item in items {
            let details = info(item)
            guard let family = details.familyKey, !family.isEmpty, let size = details.sizeKey else {
                result.append(item)
                continue
            }
            let key = family + "|" + size
            let rank = (details.hasPrice ? 2 : 0) + (details.hasImage ? 1 : 0)
            if let slot = slots[key] {
                if rank > slot.rank {
                    result[slot.index] = item
                    slots[key] = (index: slot.index, rank: rank)
                }
            } else {
                slots[key] = (index: result.count, rank: rank)
                result.append(item)
            }
        }
        return result
    }

    /// Ein Artikel der Familie (aus `public_catalog_articles`).
    public struct Member: Sendable {
        public let articleID: String
        public let sizeKey: String?
        public let size: String
        public let amount: Decimal?
        public let hasImage: Bool

        public init(articleID: String, sizeKey: String?, size: String, amount: Decimal?, hasImage: Bool) {
            self.articleID = articleID
            self.sizeKey = sizeKey
            self.size = size
            self.amount = amount
            self.hasImage = hasImage
        }
    }

    /// Eine aktuelle Preisbeobachtung eines Familienartikels.
    public struct Price: Sendable {
        public let articleID: String
        public let price: Decimal
        public let unitPrice: Decimal?
        public let unit: String?
        public let observedAt: Date

        public init(articleID: String, price: Decimal, unitPrice: Decimal?, unit: String?, observedAt: Date) {
            self.articleID = articleID
            self.price = price
            self.unitPrice = unitPrice
            self.unit = unit
            self.observedAt = observedAt
        }
    }

    /// Eine andere Größe mit ihrem günstigsten aktuellen Preis (nil: „Noch kein Preis“).
    public struct SizeOption: Equatable, Identifiable, Sendable {
        public let articleID: String
        public let size: String
        public let amount: Decimal?
        public let price: Decimal?
        public let unitPrice: Decimal?
        public let unit: String?
        public let observedAt: Date?

        public var id: String { articleID }

        public init(articleID: String, size: String, amount: Decimal? = nil, price: Decimal? = nil,
                    unitPrice: Decimal? = nil, unit: String? = nil, observedAt: Date? = nil) {
            self.articleID = articleID
            self.size = size
            self.amount = amount
            self.price = price
            self.unitPrice = unitPrice
            self.unit = unit
            self.observedAt = observedAt
        }
    }

    /// Andere Größen derselben Familie: je Größe ein Eintrag mit dem günstigsten Preis, ohne die
    /// Größe des aktuellen Artikels; sortiert nach Grundpreis. Größen ohne Preis fehlen.
    public static func otherSizes(currentArticleID: String, members: [Member], prices: [Price]) -> [SizeOption] {
        let currentSize = members.first { $0.articleID == currentArticleID }?.sizeKey
        var cheapest: [String: Price] = [:]
        for price in prices where cheapest[price.articleID].map({ price.price < $0.price }) ?? true {
            cheapest[price.articleID] = price
        }

        var order: [String] = []
        var bySize: [String: (member: Member, price: Price?)] = [:]
        for member in members where member.articleID != currentArticleID {
            let key = member.sizeKey ?? "id:" + member.articleID
            if key == currentSize { continue }
            let price = cheapest[member.articleID]
            guard let known = bySize[key] else {
                order.append(key)
                bySize[key] = (member: member, price: price)
                continue
            }
            let better: Bool
            if let price {
                better = known.price.map { price.price < $0.price } ?? true
            } else {
                better = known.price == nil && member.hasImage && !known.member.hasImage
            }
            if better { bySize[key] = (member: member, price: price) }
        }

        // Größen ohne Preis fehlen vorerst (Betreiberentscheidung 14.12.2026).
        let options = order.compactMap { key -> SizeOption? in
            guard let entry = bySize[key], entry.price != nil else { return nil }
            return SizeOption(articleID: entry.member.articleID, size: entry.member.size, amount: entry.member.amount,
                              price: entry.price?.price, unitPrice: entry.price?.unitPrice,
                              unit: entry.price?.unit, observedAt: entry.price?.observedAt)
        }
        return sorted(options)
    }

    /// Mit Preis nach Grundpreis (ohne Grundpreis nach Preis dahinter), danach ohne Preis nach Größe.
    /// Gleichstand behält die bisherige Reihenfolge.
    public static func sorted(_ options: [SizeOption]) -> [SizeOption] {
        let indexed = Array(options.enumerated())
        let priced = indexed.filter { $0.element.price != nil }.sorted { left, right in
            let a = left.element, b = right.element
            switch (a.unitPrice, b.unitPrice) {
            case let (x?, y?) where x != y: return x < y
            case (.some, .none): return true
            case (.none, .some): return false
            default: break
            }
            if let x = a.price, let y = b.price, x != y { return x < y }
            return left.offset < right.offset
        }
        let unpriced = indexed.filter { $0.element.price == nil }.sorted { left, right in
            switch (left.element.amount, right.element.amount) {
            case let (x?, y?) where x != y: return x < y
            case (.some, .none): return true
            case (.none, .some): return false
            default: return left.offset < right.offset
            }
        }
        return (priced + unpriced).map(\.element)
    }

    // MARK: - Zahlen

    private static func normalizedUnit(_ unit: String?) -> String? {
        let value = (unit ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        return value.isEmpty ? nil : value
    }

    private static func amountLabel(_ value: Decimal, unit: String) -> String {
        switch unit {
        case "ml": value >= 1000 ? "\(german(value / 1000)) l" : "\(german(value)) ml"
        case "g": value >= 1000 ? "\(german(value / 1000)) kg" : "\(german(value)) g"
        case "each": "\(german(value)) Stück"
        default: "\(german(value)) \(unit)"
        }
    }

    /// Auf drei Nachkommastellen gerundet, ohne überflüssige Nullen: 1500, 1.5, 0.33.
    private static func plain(_ value: Decimal) -> String {
        var input = value
        var rounded = Decimal()
        NSDecimalRound(&rounded, &input, 3, .plain)
        return "\(rounded)"
    }

    private static func german(_ value: Decimal) -> String {
        plain(value).replacingOccurrences(of: ".", with: ",")
    }
}
