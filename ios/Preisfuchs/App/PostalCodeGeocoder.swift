@preconcurrency import CoreLocation
import PreisfuchsData

/// Ungefähre Mitte einer Postleitzahl über den Ortsdienst des Geräts (ohne Standortfreigabe), nur wenn
/// Korblo die PLZ nicht aus den eigenen Filialdaten kennt. Es geht nur die PLZ hinaus, kein Standort.
enum PostalCodeGeocoder {
    static func center(of postalCode: String) async -> GeoPoint? {
        guard let placemarks = try? await CLGeocoder().geocodeAddressString("\(postalCode), Deutschland"),
              let coordinate = placemarks.first(where: { $0.isoCountryCode == "DE" })?.location?.coordinate
        else { return nil }
        return GeoPoint(latitude: coordinate.latitude, longitude: coordinate.longitude)
    }
}
