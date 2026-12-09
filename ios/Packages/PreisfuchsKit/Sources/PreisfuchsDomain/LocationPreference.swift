import Foundation

public struct LocationPreference: Equatable, Sendable {
    public static let postalCodeKey = "korbwert.location.postalCode"
    public static let radiusKey = "korbwert.location.radiusKM"
    /// Umkreis-Stufen wie im Web und in der Android-App (docs/SUCHE.md), Standard 5 km.
    public static let radiusOptions: [Double] = [2, 5, 10, 15, 25]
    public static let defaultRadiusKM: Double = 5
    public let postalCode: String
    /// Immer eine der `radiusOptions`.
    public let radiusKM: Double

    /// Ein Umkreis außerhalb der Stufen (früher Schieber 1–100 km) gilt als nächste Stufe.
    public init?(postalCode: String, radiusKM: Double) {
        guard Self.isValidPostalCode(postalCode), radiusKM.isFinite, radiusKM > 0 else { return nil }
        self.postalCode = postalCode
        self.radiusKM = Self.nearestRadius(radiusKM)
    }

    /// Nächste Stufe, bei Gleichstand die kleinere; Unlesbares (0, negativ, NaN) ergibt den Standard.
    public static func nearestRadius(_ value: Double) -> Double {
        guard value.isFinite, value > 0 else { return defaultRadiusKM }
        return radiusOptions.reduce(radiusOptions[0]) { best, option in
            abs(option - value) < abs(best - value) ? option : best
        }
    }

    public static func isValidPostalCode(_ value: String) -> Bool {
        value.utf8.count == 5 && value.utf8.allSatisfy { (48...57).contains($0) }
    }
}
