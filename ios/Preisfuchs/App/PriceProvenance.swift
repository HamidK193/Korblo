import PreisfuchsDomain
import SwiftUI

/// Kleines Datum unten rechts am Preis („03.12.26“, AGENTS.md); ältere Beobachtungen in Warnfarbe.
/// Die Herkunft steht bewusst nicht am Preis (Betreiberentscheidung 08.12.2026); Lizenzen nennt „Datenquellen“.
struct ObservedDate: View {
    let observedAt: Date
    var now: Date = .now
    @Environment(\.appLanguage) private var language

    init(observation: PriceObservation, now: Date = .now) {
        self.init(date: observation.observedAt, now: now)
    }

    /// Nur ein Datum, z. B. am „Vergleichbar: … ab …“ (Beobachtung des günstigsten Basics-Angebots).
    init(date: Date, now: Date = .now) {
        observedAt = date
        self.now = now
    }

    /// Gleiche Regel wie `PriceObservation.isStale`: älter als `PricingRules.staleAfterDays`.
    private var isStale: Bool {
        now.timeIntervalSince(observedAt) > Double(PricingRules.staleAfterDays) * 24 * 60 * 60
    }

    var body: some View {
        Text(PriceFormatting.shortDate(observedAt))
            .font(.caption2.monospacedDigit())
            .lineLimit(1)
            .fixedSize()
            .foregroundStyle(isStale ? AppColors.warning : AppColors.inkSecondary)
            .accessibilityLabel(language.observationDate(observedAt, stale: isStale))
    }

    /// Sichtbarer Text: nur das Datum („03.12.26“), ohne „Stand:“ oder „Beobachtet am“.
    static func text(for observation: PriceObservation) -> String {
        PriceFormatting.shortDate(observation.observedAt)
    }

    /// VoiceOver liest das volle Datum und den Hinweis auf alte Beobachtungen.
    static func accessibilityText(for observation: PriceObservation, now: Date = .now, language: AppLanguage = .de) -> String {
        language.observationDate(observation.observedAt, stale: observation.isStale(at: now))
    }
}

extension AppLanguage {
    func observationDate(_ date: Date, stale: Bool) -> String {
        let key = stale ? "Stand %@, möglicherweise veraltet" : "Stand %@"
        return text(key, fallback: key, PriceFormatting.date(date))
    }

    func offerConditions(for price: PriceObservation) -> [String] {
        var conditions: [String] = []
        if let until = price.validUntil {
            conditions.append(text("gültig bis %@", fallback: "gültig bis %@", PriceFormatting.date(until)))
        }
        if price.isAppDiscount {
            let key = price.personalized == true ? "Nur mit %@ · personalisiert" : "Nur mit %@"
            conditions.append(text(key, fallback: key, price.appName ?? text("Händler-App")))
        }
        return conditions
    }
}
