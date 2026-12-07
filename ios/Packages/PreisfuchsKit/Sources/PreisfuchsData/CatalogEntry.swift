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

    public var id: UUID { articleId }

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
