import PreisfuchsDomain
import SwiftUI

/// Kleines Datum unten rechts am Preis („03.12.26“, AGENTS.md); ältere Beobachtungen in Warnfarbe.
/// Die Herkunft steht bewusst nicht am Preis (Betreiberentscheidung 08.12.2026); Lizenzen nennt „Datenquellen“.
struct ObservedDate: View {
    let observation: PriceObservation
    var now: Date = .now

    var body: some View {
        Text(PriceFormatting.shortDate(observation.observedAt))
            .font(.caption2.monospacedDigit())
            .foregroundStyle(observation.isStale(at: now) ? AppColors.warning : AppColors.inkSecondary)
            .accessibilityLabel("Stand " + PriceFormatting.date(observation.observedAt)
                + (observation.isStale(at: now) ? ", möglicherweise veraltet" : ""))
    }
}
