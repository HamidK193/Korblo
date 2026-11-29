import Foundation
import PreisfuchsDomain
import Testing

@Suite("Preisherkunft")
struct PriceSourceDetailsTests {
    @Test("Stand zeigt ein zweistelliges deutsches Datum")
    func observationDateText() {
        let details = sourceDetails(observedAt: "2026-02-03T12:00:00Z")
        #expect(details.observedAtText == "Stand: 03.02.2026")
    }

    @Test("Stand wechselt im Winter und Sommer am Berliner Tagesbeginn")
    func berlinCalendarDay() {
        #expect(sourceDetails(observedAt: "2026-11-28T22:59:59Z").observedAtText == "Stand: 28.11.2026")
        #expect(sourceDetails(observedAt: "2026-11-28T23:00:00Z").observedAtText == "Stand: 29.11.2026")
        #expect(sourceDetails(observedAt: "2026-07-08T21:59:59Z").observedAtText == "Stand: 08.07.2026")
        #expect(sourceDetails(observedAt: "2026-07-08T22:00:00Z").observedAtText == "Stand: 09.07.2026")
    }

    @Test("Gültigkeit zeigt vorhandene Grenzen und erfindet keine fehlenden Daten")
    func validityBoundaries() {
        #expect(sourceDetails().validityText == nil)
        #expect(sourceDetails(validFrom: "2026-11-02").validityText == "Gültig ab: 02.11.2026")
        #expect(sourceDetails(validUntil: "2026-11-07").validityText == "Gültig bis: 07.11.2026")
        #expect(sourceDetails(validFrom: "2026-11-02", validUntil: "2026-11-07").validityText == "Gültig: 02.11.2026 bis 07.11.2026")
    }

    @Test("Quelle, Markt und Ort entfernen äußere Leerzeichen")
    func trimsMetadata() {
        let details = sourceDetails(source: " \nOpen Prices\t", retailer: " REWE ", location: "\nBerlin\t")
        #expect(details.source == "Open Prices")
        #expect(details.retailer == "REWE")
        #expect(details.location == "Berlin")
    }

    @Test("Fehlende Herkunftsangaben haben ehrliche Ersatztexte", arguments: ["", " \t\n"])
    func missingMetadata(_ empty: String) {
        let details = sourceDetails(source: empty, retailer: empty, location: empty, detail: empty)
        #expect(details.source == "Unbekannte Quelle")
        #expect(details.retailer == "Markt nicht angegeben")
        #expect(details.location == "Ort nicht angegeben")
        #expect(details.sourceDetail == nil)
        #expect(details.sourceURL == nil)
    }

    @Test("Lizenztext bleibt Text und wird nicht als Quellen-Link ausgegeben")
    func licenseRemainsText() {
        let details = sourceDetails(detail: " \nODbL 1.0\t")
        #expect(details.sourceDetail == "ODbL 1.0")
        #expect(details.sourceURL == nil)
    }

    @Test("HTTP- und HTTPS-Quellen sind als Link verfügbar", arguments: [
        "https://prices.openfoodfacts.org/prices/123",
        "http://example.org/receipt/123"
    ])
    func webSourceLinks(_ address: String) {
        let details = sourceDetails(detail: " \n\(address)\t")
        #expect(details.sourceDetail == address)
        #expect(details.sourceURL?.absoluteString == address)
    }

    @Test("Relative und ungeeignete Adressen bleiben nicht klickbarer Text", arguments: [
        "/prices/123", "//example.org/prices/123", "example.org/prices/123",
        "ftp://example.org/receipt", "mailto:person@example.org",
        "javascript:alert(1)", "https://", "https:receipt"
    ])
    func unsuitableSourceLinks(_ address: String) {
        let details = sourceDetails(detail: address)
        #expect(details.sourceDetail == address)
        #expect(details.sourceURL == nil)
    }

    @Test("Quelldetail wiederholt den Quellennamen nicht")
    func repeatedSourceNameIsOmitted() {
        let details = sourceDetails(source: " Open Prices ", detail: "\nOpen Prices\t")
        #expect(details.sourceDetail == nil)
        #expect(details.sourceURL == nil)
    }

    @Test("Nutzermeldungen erhalten ohne Statusfeld keinen abgeleiteten Prüfstatus", arguments: [
        "Community", "Preisfuchs Nutzermeldung", " community ", " PREISFUCHS NUTZERMELDUNG\n"
    ])
    func userReportStatusDoesNotDependOnConfidence(_ source: String) {
        for confidence in [0.0, 0.5, 1.0] {
            let details = sourceDetails(source: source, confidence: confidence)
            #expect(details.isUserReport)
            #expect(details.userReportStatusText == "Prüfstatus nicht verfügbar")
        }
    }

    @Test("Übernommene Nutzermeldungen gelten als geprüft", arguments: ["Nutzermeldung", " nutzermeldung "])
    func moderatedUserReportIsChecked(_ source: String) {
        let details = sourceDetails(source: source, confidence: 0.7)
        #expect(details.isUserReport)
        #expect(details.userReportStatusText == "geprüft")
    }

    @Test("Andere Quellen werden nicht als Nutzermeldung bezeichnet", arguments: [
        "Open Prices", "Prospekt", "Community Prospekt", ""
    ])
    func otherSourcesHaveNoReviewStatus(_ source: String) {
        let details = sourceDetails(source: source)
        #expect(!details.isUserReport)
        #expect(details.userReportStatusText == nil)
    }

    @Test("Hinweis benennt Preise ausdrücklich als Beobachtungen")
    func fixedDisclaimer() {
        #expect(PriceSourceDetails.disclaimer == "Beobachtung, kein garantierter Preis.")
    }
}

private func sourceDetails(
    source: String = "Open Prices",
    retailer: String = "REWE",
    location: String = "Berlin",
    detail: String = "",
    observedAt: String = "2026-11-29T12:00:00Z",
    confidence: Double = 1,
    validFrom: String? = nil,
    validUntil: String? = nil
) -> PriceSourceDetails {
    PriceSourceDetails(observation: PriceObservation(
        id: "source-test", retailer: retailer, storeLocation: location, price: 1,
        observedAt: ISO8601DateFormatter().date(from: observedAt)!,
        source: source, sourceDetail: detail, confidence: confidence,
        validFrom: validFrom.flatMap(LocalDate.init(string:)),
        validUntil: validUntil.flatMap(LocalDate.init(string:))
    ))
}
