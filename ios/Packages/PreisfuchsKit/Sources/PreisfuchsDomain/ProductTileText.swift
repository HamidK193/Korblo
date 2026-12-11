import Foundation

/// Zeilen der Schrift-Kachel für Produkte ohne Foto (Betreiberentscheidung 11.12.2026), wie `tileLines`
/// auf korblo.de: Marke, Name ohne vorangestellte Marke, Packung.
public struct ProductTileText: Equatable, Sendable {
    public let brand: String?
    public let name: String
    public let packageSize: String?

    public init(brand: String?, name: String, packageSize: String?) {
        let cleanBrand = Self.squeezed(brand ?? "")
        var cleanName = Self.squeezed(name)
        let german = Locale(identifier: "de_DE")
        let lowerName = cleanName.lowercased(with: german)
        let lowerBrand = cleanBrand.lowercased(with: german)
        if !cleanBrand.isEmpty, lowerName.hasPrefix(lowerBrand) {
            let after = lowerName.dropFirst(lowerBrand.count).first
            if after.map({ !$0.isLetter && !$0.isNumber }) ?? true {
                let rest = String(cleanName.dropFirst(cleanBrand.count))
                    .trimmingCharacters(in: CharacterSet(charactersIn: " ,;:|–—-"))
                if !rest.isEmpty { cleanName = rest }
            }
        }
        let cleanSize = Self.squeezed(packageSize ?? "")
        self.brand = cleanBrand.isEmpty ? nil : cleanBrand
        self.name = cleanName
        self.packageSize = cleanSize.isEmpty ? nil : cleanSize
    }

    public init(product: GroceryProduct) {
        self.init(brand: product.brandName, name: product.name, packageSize: product.packageSize)
    }

    private static func squeezed(_ text: String) -> String {
        text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }
}
