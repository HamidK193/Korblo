import Foundation

/// Zeilen der Schrift-Kachel für Produkte ohne Foto (Betreiberentscheidung 11.12.2026), wie `tileLines`
/// auf korblo.de: Marke, Name ohne die Marke, Packung.
public struct ProductTileText: Equatable, Sendable {
    public let brand: String?
    public let name: String
    public let packageSize: String?

    public init(brand: String?, name: String, packageSize: String?) {
        let cleanBrand = Self.squeezed(brand ?? "")
        let cleanSize = Self.squeezed(packageSize ?? "")
        self.brand = cleanBrand.isEmpty ? nil : cleanBrand
        self.name = Self.removingBrand(cleanBrand, from: Self.squeezed(name))
        self.packageSize = cleanSize.isEmpty ? nil : cleanSize
    }

    public init(product: GroceryProduct) {
        self.init(brand: product.brandName, name: product.name, packageSize: product.packageSize)
    }

    /// Name ohne die Marke als ganzes Wort (vorn, mitten oder hinten); bleibt nichts übrig, der ganze Name.
    static func removingBrand(_ brand: String, from name: String) -> String {
        guard !brand.isEmpty else { return name }
        let german = Locale(identifier: "de_DE")
        var start = name.startIndex
        while start < name.endIndex,
              let range = name.range(of: brand, options: .caseInsensitive, range: start..<name.endIndex, locale: german) {
            let before = range.lowerBound > name.startIndex ? name[name.index(before: range.lowerBound)] : nil
            let after = range.upperBound < name.endIndex ? name[range.upperBound] : nil
            if !isWordCharacter(before) && !isWordCharacter(after) {
                let rest = squeezed(String(name[..<range.lowerBound]) + " " + String(name[range.upperBound...]))
                    .replacingOccurrences(of: " ,", with: ",")
                    .replacingOccurrences(of: " ;", with: ";")
                    .replacingOccurrences(of: " :", with: ":")
                    .trimmingCharacters(in: CharacterSet(charactersIn: " ,;:|–—-"))
                return rest.isEmpty ? name : rest
            }
            start = name.index(after: range.lowerBound)
        }
        return name
    }

    private static func isWordCharacter(_ character: Character?) -> Bool {
        character.map { $0.isLetter || $0.isNumber } ?? false
    }

    private static func squeezed(_ text: String) -> String {
        text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }
}
