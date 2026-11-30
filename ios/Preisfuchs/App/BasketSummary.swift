import PreisfuchsDomain
import SwiftUI

struct BasketSummary: View {
    let comparison: BasketComparison

    var body: some View {
        Section("Summe je Markt · geschätzt") {
            Text("Mengen zählen Packungen. Beobachtungen können aus verschiedenen Filialen stammen; Preise und Verfügbarkeit können abweichen.")
                .font(.caption).foregroundStyle(.secondary)
            if comparison.markets.isEmpty {
                Text("Keine vergleichbaren Preisbeobachtungen für diese Liste vorhanden.")
            }
            if comparison.cheapestCompleteMarketIDs.isEmpty {
                Text("Kein Markt hat Preise für alle Artikel. Teilsummen sind kein vollständiger Marktvergleich.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(comparison.markets) { market in
                DisclosureGroup {
                    ForEach(market.lines) { line in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(line.quantity) × \(line.product.name)")
                            Text("\(PriceFormatting.euro(line.total)) · \(PriceFormatting.euro(line.observation.price)) je Packung")
                            PriceProvenance(price: line.observation)
                        }
                        .padding(.vertical, 4)
                    }
                    ForEach(market.missingProducts) { product in
                        Text("\(product.name) · kein Preis vorhanden")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(market.retailer) · \(PriceFormatting.euro(market.total)) \(market.isComplete ? "geschätzt" : "Teilsumme")")
                        Text("\(market.lines.count) von \(market.productCount) Artikeln mit Preis")
                            .font(.caption).foregroundStyle(.secondary)
                        if comparison.cheapestCompleteMarketIDs.contains(market.id) {
                            Text("Günstigster vollständiger Warenkorb · geschätzt")
                                .font(.caption.weight(.semibold)).foregroundStyle(.green)
                        }
                        Text("Quellen: \(Set(market.lines.map { $0.observation.source }).sorted().joined(separator: ", "))")
                            .font(.caption)
                        if let oldest = market.lines.map({ $0.observation.observedAt }).min() {
                            Text("Stand: \(PriceFormatting.date(oldest)) · älteste Beobachtung; Einzelstände aufklappen")
                                .font(.caption)
                        }
                        if market.lines.contains(where: { $0.observation.isStale(at: .now) }) {
                            Text("möglicherweise veraltet").font(.caption).foregroundStyle(.orange)
                        }
                    }
                }
            }
        }
    }
}
