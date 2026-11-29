import Foundation

/// Presentation text derived only from metadata retained by PriceObservation.
public struct PriceSourceDetails: Sendable {
    private let observation: PriceObservation

    public init(observation: PriceObservation) {
        self.observation = observation
    }

    public static let disclaimer = "Beobachtung, kein garantierter Preis."

    public var source: String {
        nonEmpty(observation.source) ?? "Unbekannte Quelle"
    }

    public var observedAtText: String {
        "Stand: \(PriceFormatting.date(observation.observedAt))"
    }

    public var retailer: String {
        nonEmpty(observation.retailer) ?? "Markt nicht angegeben"
    }

    public var location: String {
        nonEmpty(observation.storeLocation) ?? "Ort nicht angegeben"
    }

    public var validityText: String? {
        switch (observation.validFrom, observation.validUntil) {
        case let (start?, end?):
            return "Gültig: \(PriceFormatting.date(start)) bis \(PriceFormatting.date(end))"
        case let (start?, nil):
            return "Gültig ab: \(PriceFormatting.date(start))"
        case let (nil, end?):
            return "Gültig bis: \(PriceFormatting.date(end))"
        case (nil, nil):
            return nil
        }
    }

    public var isUserReport: Bool {
        ["community", "nutzermeldung", "preisfuchs nutzermeldung"].contains(source.lowercased())
    }

    public var userReportStatusText: String? {
        // Only reviewed reports become price observations (private.moderate_price_report
        // writes source "Nutzermeldung"); unreviewed reports never reach this list.
        guard isUserReport else { return nil }
        return source.lowercased() == "nutzermeldung" ? "geprüft" : "Prüfstatus nicht verfügbar"
    }

    public var sourceDetail: String? {
        guard let detail = nonEmpty(observation.sourceDetail), detail != source else { return nil }
        return detail
    }

    public var sourceURL: URL? {
        guard let detail = sourceDetail,
              let url = URL(string: detail),
              let scheme = url.scheme?.lowercased(),
              ["https", "http"].contains(scheme),
              let host = url.host, !host.isEmpty
        else { return nil }
        return url
    }

    private func nonEmpty(_ value: String) -> String? {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}
