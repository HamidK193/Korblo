import Foundation

public struct PriceAlarm: Codable, Hashable, Sendable {
    public let productID: String
    public let targetPrice: Decimal
    public let notificationsEnabled: Bool

    public init?(productID: String, targetPrice: Decimal, notificationsEnabled: Bool = false) {
        guard !productID.isEmpty, Self.isValidTarget(targetPrice) else { return nil }
        self.productID = productID
        self.targetPrice = targetPrice
        self.notificationsEnabled = notificationsEnabled
    }

    /// Accepts euros with a comma or decimal point and at most two decimal places.
    /// Group separators, exponents, currency suffixes and partial parses are rejected.
    public static func parseTarget(_ input: String) -> Decimal? {
        let input = input.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = input.split(whereSeparator: { $0 == "," || $0 == "." })
        let separators = input.filter { $0 == "," || $0 == "." }.count
        guard !input.isEmpty, separators <= 1,
              parts.count == separators + 1,
              parts.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy { (48...57).contains($0) } }),
              separators == 0 || (parts.last?.count ?? 0) <= 2,
              let value = Decimal(string: input.replacingOccurrences(of: ",", with: "."), locale: Locale(identifier: "en_US_POSIX")),
              isValidTarget(value)
        else { return nil }
        return value
    }

    public static func isValidTarget(_ price: Decimal) -> Bool {
        !price.isNaN && price > 0 && price < 200
    }

    /// Only public comparison prices trigger an alarm. Observation age stays
    /// visible to the user; expired offers and future observations do not count.
    public func match(in product: GroceryProduct, now: Date = .now) -> PriceObservation? {
        guard product.id == productID else { return nil }
        let eligible = product.prices.filter {
            !$0.price.isNaN && $0.price > 0 && $0.observedAt <= now
        }
        let currentProduct = GroceryProduct(
            id: product.id, name: product.name, category: product.category,
            packageSize: product.packageSize, symbolName: product.symbolName, prices: eligible
        )
        return currentProduct.comparisonPrices(now: now).first { $0.price <= targetPrice }
    }

    private enum CodingKeys: String, CodingKey {
        case productID, targetPrice, notificationsEnabled
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let productID = try container.decode(String.self, forKey: .productID)
        let targetPrice = try container.decode(Decimal.self, forKey: .targetPrice)
        let notificationsEnabled = try container.decodeIfPresent(Bool.self, forKey: .notificationsEnabled) ?? false
        guard let alarm = Self(productID: productID, targetPrice: targetPrice, notificationsEnabled: notificationsEnabled) else {
            throw DecodingError.dataCorruptedError(forKey: .targetPrice, in: container, debugDescription: "Invalid local price alarm")
        }
        self = alarm
    }
}
