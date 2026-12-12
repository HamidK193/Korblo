import PreisfuchsDomain
import SwiftUI

/// Kleines Datum unten rechts am Preis („03.12.26“, AGENTS.md); ältere Beobachtungen in Warnfarbe.
/// Die Herkunft steht bewusst nicht am Preis (Betreiberentscheidung 08.12.2026); Lizenzen nennt „Datenquellen“.
struct ObservedDate: View {
    let observedAt: Date
    var now: Date = .now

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
            .accessibilityLabel("Stand " + PriceFormatting.date(observedAt) + (isStale ? ", möglicherweise veraltet" : ""))
    }

    /// Sichtbarer Text: nur das Datum („03.12.26“), ohne „Stand:“ oder „Beobachtet am“.
    static func text(for observation: PriceObservation) -> String {
        PriceFormatting.shortDate(observation.observedAt)
    }

    /// VoiceOver liest das volle Datum und den Hinweis auf alte Beobachtungen.
    static func accessibilityText(for observation: PriceObservation, now: Date = .now) -> String {
        "Stand " + PriceFormatting.date(observation.observedAt)
            + (observation.isStale(at: now) ? ", möglicherweise veraltet" : "")
    }
}
