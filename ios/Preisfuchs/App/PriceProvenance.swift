import PreisfuchsDomain
import SwiftUI

/// Datum der Beobachtung am Preis. Die Herkunft steht bewusst nicht am Preis
/// (Betreiberentscheidung 08.12.2026); Lizenzen nennt die Seite „Datenquellen“.
struct PriceProvenance: View {
    let price: PriceObservation
    var now: Date = .now

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text("Stand: \(PriceFormatting.date(price.observedAt))")
            if price.isStale(at: now) {
                Label("möglicherweise veraltet", systemImage: "clock.badge.exclamationmark")
                    .foregroundStyle(.orange)
            }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }
}

/// Kleines Datum unten rechts am Preis („03.12.26“, AGENTS.md); ältere Beobachtungen in Warnfarbe.
struct ObservedDate: View {
    let observation: PriceObservation
    var now: Date = .now

    var body: some View {
        Text(PriceFormatting.shortDate(observation.observedAt))
            .font(.caption2.monospacedDigit())
            .foregroundStyle(observation.isStale(at: now) ? Color.orange : Color.secondary)
            .accessibilityLabel("Stand " + PriceFormatting.date(observation.observedAt)
                + (observation.isStale(at: now) ? ", möglicherweise veraltet" : ""))
    }
}
