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
