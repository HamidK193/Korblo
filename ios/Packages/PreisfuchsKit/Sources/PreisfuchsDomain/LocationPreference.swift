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

/// Filiale im Umkreis: Händlername (wie in `stores` → `retailers`) und Entfernung zur Mitte des Standorts.
public struct StoreDistance: Equatable, Sendable {
    public let retailer: String
    public let distanceKM: Double

    public init(retailer: String, distanceKM: Double) {
        self.retailer = retailer
        self.distanceKM = distanceKM
    }
}

/// Filialen im Umkreis für die Sortierung „Entfernung“ (docs/SUCHE.md): je Markt im Umkreis
/// (`Chains.nearbyKeys`, bei Netto zusätzlich je Händler) die kleinste Entfernung.
public struct StoreDistances: Equatable, Sendable {
    /// Schlüssel wie „rewe“, „netto“ und „netto:netto_dansk“ → Entfernung der nächsten Filiale in km.
    public let nearestKM: [String: Double]

    public init(_ stores: [StoreDistance]) {
        var nearest: [String: Double] = [:]
        for store in stores where store.distanceKM.isFinite && store.distanceKM >= 0 {
            for key in Chains.nearbyKeys(forStores: [store.retailer]) {
                nearest[key] = min(nearest[key] ?? store.distanceKM, store.distanceKM)
            }
        }
        nearestKM = nearest
    }

    /// Keine Filiale einer Standardkette im Umkreis: „Entfernung“ wird nicht angeboten.
    public var isEmpty: Bool { nearestKM.isEmpty }

    /// Märkte im Umkreis, gleich wie `Chains.nearbyKeys(forStores:)` über dieselben Filialen.
    public var keys: Set<String> { Set(nearestKM.keys) }

    /// Entfernung der nächsten Filiale, zu der ein Preis dieses Händlers passt, nach der Regel von
    /// `Chains.isNearby` (docs/KETTEN.md „Umkreis je Händler“): gleiche Kette; bei Netto mit bekanntem Händler
    /// nur Filialen dieses Händlers, bei „Netto“ ohne Zusatz jede Netto-Filiale. nil ohne passende Filiale.
    public func distanceKM(forRetailer retailer: String) -> Double? {
        nearestKM.filter { entry in Chains.isNearby(retailer: retailer, in: Set([entry.key])) }.values.min()
    }
}
