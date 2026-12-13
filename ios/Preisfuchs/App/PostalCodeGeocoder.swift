@preconcurrency import CoreLocation
import PreisfuchsData
import PreisfuchsDomain

/// Apples Ortsdienst in beide Richtungen. Postleitzahl → ungefähre Mitte (ohne Standortfreigabe), nur wenn
/// Korblo die PLZ nicht aus den eigenen Filialdaten kennt; dabei geht nur die PLZ hinaus. Ort → Postleitzahl
/// für „Meinen Standort verwenden“; dabei geht der ungefähre Standort an Apple, nicht an Korblo.
enum PostalCodeGeocoder {
    /// Deutsche Postleitzahl zu einem Ort; nil außerhalb Deutschlands oder ohne Treffer.
    static func postalCode(latitude: Double, longitude: Double) async -> String? {
        let location = CLLocation(latitude: latitude, longitude: longitude)
        guard let placemark = try? await CLGeocoder()
            .reverseGeocodeLocation(location, preferredLocale: Locale(identifier: "de_DE")).first
        else { return nil }
        return germanPostalCode(country: placemark.isoCountryCode, postalCode: placemark.postalCode)
    }

    /// Nur fünfstellige Postleitzahlen aus Deutschland zählen; alles andere bleibt bei der Eingabe von Hand.
    static func germanPostalCode(country: String?, postalCode: String?) -> String? {
        guard country == "DE", let postalCode, LocationPreference.isValidPostalCode(postalCode) else { return nil }
        return postalCode
    }

    static func center(of postalCode: String) async -> GeoPoint? {
        guard let placemarks = try? await CLGeocoder().geocodeAddressString("\(postalCode), Deutschland"),
              let coordinate = placemarks.first(where: { $0.isoCountryCode == "DE" })?.location?.coordinate
        else { return nil }
        return GeoPoint(latitude: coordinate.latitude, longitude: coordinate.longitude)
    }
}
