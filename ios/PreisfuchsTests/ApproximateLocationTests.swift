import Foundation
import Testing
@testable import Preisfuchs

@Suite("Meinen Standort verwenden")
struct ApproximateLocationTests {
    @Test("Aus dem Ort zählt nur eine fünfstellige Postleitzahl aus Deutschland")
    func germanPostalCode() {
        #expect(PostalCodeGeocoder.germanPostalCode(country: "DE", postalCode: "80331") == "80331")
        #expect(PostalCodeGeocoder.germanPostalCode(country: "AT", postalCode: "5020") == nil)
        #expect(PostalCodeGeocoder.germanPostalCode(country: "US", postalCode: "95014") == nil)
        #expect(PostalCodeGeocoder.germanPostalCode(country: "DE", postalCode: nil) == nil)
        #expect(PostalCodeGeocoder.germanPostalCode(country: nil, postalCode: "80331") == nil)
        #expect(PostalCodeGeocoder.germanPostalCode(country: "DE", postalCode: "8033") == nil)
    }

    @Test("Hinweis nur ohne Ergebnis; ohne Freigabe bleibt die Eingabe der Weg")
    func messages() {
        #expect(LocationTexts.message(for: .postalCode("80331")) == nil)
        #expect(LocationTexts.message(for: .denied) == LocationTexts.locationDenied)
        #expect(LocationTexts.message(for: .unavailable) == LocationTexts.locationUnavailable)
        #expect(LocationTexts.locationDenied.contains("Postleitzahl"))
        #expect(LocationTexts.locationUnavailable.contains("Postleitzahl"))
        #expect(LocationTexts.approximate.contains("ungefähr"))
    }
}
