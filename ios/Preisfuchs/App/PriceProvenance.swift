import PreisfuchsDomain
import SwiftUI

/// Kleines Datum unten rechts am Preis („03.12.26“, AGENTS.md); ältere Beobachtungen in Warnfarbe.
/// Die Herkunft steht bewusst nicht am Preis (Betreiberentscheidung 08.12.2026); Lizenzen nennt „Datenquellen“.
struct ObservedDate: View {
    let observation: PriceObservation
    var now: Date = .now

    var body: some View {
        Text(Self.text(for: observation))
            .font(.caption2.monospacedDigit())
            .foregroundStyle(observation.isStale(at: now) ? AppColors.warning : AppColors.inkSecondary)
            .accessibilityLabel(Self.accessibilityText(for: observation, now: now))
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
