import Foundation
import PreisfuchsDomain

public struct CatalogEntry: Decodable, Equatable, Identifiable, Sendable {
    public let articleId: UUID
    public let productId: String
    public let gtin: String?
    public let name: String
    public let brandName: String?
    public let brandType: String?
    public let category: String
    public let packageSize: String
    public let imageUrl: String?
    public let imageThumbUrl: String?
    public let imageSourceUrl: String?
    public let imageLicense: String?
    public let imageAttribution: String?
    /// Erst ab Migration 20261209150000: Basics-Produkttyp (z. B. `water_15l`) für „Vergleichbar: … ab …“.
    public let basicType: String?
    /// Erst ab Migration 20261209150000: Gibt es gerade einen öffentlichen Preis? Fehlt bei älteren Datenbanken.
    public let hasPrice: Bool?
    /// Erst ab Migration 20261209160000: gleiches Produkt (andere Barcodes, andere Größen), z. B. `saskia:still wasser`.
    public let familyKey: String?
    /// Erst ab Migration 20261209160000: Packung des Artikels (`{"total": "1.5E+3", "unit": "ml", …}`).
    public let `package`: ArticlePackage?

    public var id: UUID { articleId }

    /// Größenschlüssel für Dubletten: Menge + Einheit der Packung, sonst der Text (`ProductFamilies.sizeKey`).
    public var sizeKey: String? {
        ProductFamilies.sizeKey(total: self.package?.total, unit: self.package?.unit, packageSize: packageSize)
    }

    public func familyInfo(hasPrice: Bool) -> ProductFamilies.Info {
        ProductFamilies.Info(familyKey: familyKey, sizeKey: sizeKey, hasPrice: hasPrice, hasImage: packshot != nil)
    }

    private var packshot: URL? {
        guard let license = imageLicense, !license.isEmpty,
              let attribution = imageAttribution, !attribution.isEmpty,
              Self.httpsURL(imageSourceUrl) != nil,
              let full = Self.httpsURL(imageUrl) else { return nil }
        return Self.httpsURL(imageThumbUrl) ?? full
    }

    public func product(prices: [PriceObservation] = []) -> GroceryProduct {
        let image = packshot
        return GroceryProduct(
            id: articleId.uuidString,
            name: name,
            category: category,
            packageSize: packageSize,
            symbolName: PriceProductMapper.symbolName(for: category),
            prices: prices,
            imageURL: image,
            imageSourceURL: image.flatMap { _ in Self.httpsURL(imageSourceUrl) },
            imageLicense: image == nil ? nil : imageLicense,
            imageAttribution: image == nil ? nil : imageAttribution,
            brandName: brandName,
            brandType: brandType
        )
    }

    private static func httpsURL(_ value: String?) -> URL? {
        guard let value, let url = URL(string: value),
              url.scheme?.lowercased() == "https",
              let host = url.host, !host.isEmpty else { return nil }
        return url
    }
}

/// Artikel ohne öffentlichen Preis (die meisten im Katalog): sichtbar, aber hinter den Artikeln mit Preis,
/// mit „Vergleichbar: … ab …“ aus den Basics und „Preis melden“ (wie web/src/unpriced.ts und
/// mobile/src/lib/unpriced.ts).
public enum UnpricedCatalog {
    public static let noPriceLabel = "Noch kein Preis"

    /// Günstigster vergleichbarer Basics-Preis für einen Artikel ohne eigenen Preis.
    public struct ComparableBasic: Equatable, Sendable {
        public let summary: BasicSummary
        /// „Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l“
        public let text: String
    }

    /// Stabil: erst alle mit Preis, dann die ohne; sonst bleibt die Reihenfolge (alphabetisch vom Server).
    public static func pricedFirst<Item>(_ items: [Item], hasPrice: (Item) -> Bool) -> [Item] {
        items.filter { hasPrice($0) } + items.filter { !hasPrice($0) }
    }

    /// nil ohne Typ, ohne passende Basics-Übersicht oder ohne Preis.
    public static func comparable(basicType: String?, summaries: [BasicSummary]) -> ComparableBasic? {
        guard let basicType, let summary = summaries.first(where: { $0.basicType == basicType }),
              let price = summary.minComparablePrice else { return nil }
        let name = BasicProduct.typeName(summary.basicName)
        return ComparableBasic(summary: summary,
                               text: "Vergleichbar: \(name) ab \(PriceFormatting.euro(price)) \(summary.referenceLabel)")
    }
}

/// Packung eines Katalogartikels; Zahlen kommen als Text („1.5E+3“) oder als Zahl.
public struct ArticlePackage: Decodable, Equatable, Sendable {
    public let total: Decimal?
    public let unit: String?
    public let count: Decimal?
    public let amount: Decimal?

    private enum CodingKeys: String, CodingKey { case total, unit, count, amount }

    public init(total: Decimal?, unit: String?, count: Decimal? = nil, amount: Decimal? = nil) {
        self.total = total
        self.unit = unit
        self.count = count
        self.amount = amount
    }

    /// Unlesbare Felder werden nil statt die ganze Katalogzeile zu verwerfen.
    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        total = (try? values.decodeIfPresent(FlexibleNumber.self, forKey: .total))?.value
        unit = try? values.decodeIfPresent(String.self, forKey: .unit)
        count = (try? values.decodeIfPresent(FlexibleNumber.self, forKey: .count))?.value
        amount = (try? values.decodeIfPresent(FlexibleNumber.self, forKey: .amount))?.value
    }
}

public struct CatalogCursor: Equatable, Sendable {
    public let name: String
    public let articleID: UUID
}

public struct CatalogPage: Sendable {
    public let entries: [CatalogEntry]
    public let next: CatalogCursor?
}

public struct CatalogCategory: Decodable, Sendable {
    public let category: String
    public let articleCount: Int
    /// Reihenfolge der Gänge aus data/categories.json; fehlt vor der Kategorien-Migration.
    public let position: Int?
}
