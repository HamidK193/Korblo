import PreisfuchsDomain
import SwiftUI

struct BasketSummary: View {
    let comparison: BasketComparison
    let productCount: Int

    var body: some View {
        let cheapestCompleteMarketIDs = comparison.cheapestCompleteMarketIDs

        Section {
            if comparison.markets.isEmpty {
                Text("0 von \(productCount) Artikeln mit Preis")
                    .foregroundStyle(.secondary)
                    .listRowBackground(AppColors.paper)
            }
            ForEach(comparison.markets) { market in
                DisclosureGroup {
                    ForEach(market.lines) { line in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(line.quantity) × \(line.product.name)")
                                .font(.subheadline.weight(.semibold))
                            Text("\(PriceFormatting.euro(line.total)) · \(PriceFormatting.euro(line.observation.price)) je Packung")
                                .font(.subheadline.monospacedDigit())
                            PriceProvenance(price: line.observation)
                        }
                        .padding(.vertical, 4)
                    }
                    ForEach(market.missingProducts) { product in
                        Text("\(product.name) · kein Preis vorhanden")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                } label: {
                    BasketMarketLabel(market: market, isCheapest: cheapestCompleteMarketIDs.contains(market.id))
                }
                .listRowBackground(AppColors.paper)
                .listRowSeparatorTint(AppColors.border)
            }
        } header: {
            Text("Summe je Markt · geschätzt")
                .font(.headline)
                .textCase(nil)
        } footer: {
            if !comparison.markets.isEmpty {
                Text("Die Preise sind Beobachtungen aus den erfassten Filialen. Tippe auf einen Markt, um die Preise und Quellen pro Artikel zu sehen.")
            }
        }
    }
}

private struct BasketMarketLabel: View {
    let market: BasketComparison.Market
    let isCheapest: Bool
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let isAccessibilitySize = dynamicTypeSize.isAccessibilitySize
        let layout = isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))

        VStack(alignment: .leading, spacing: 6) {
            layout {
                VStack(alignment: .leading, spacing: 4) {
                    Text(market.retailer)
                        .font(.headline)
                    Text("\(market.lines.count) von \(market.productCount) Artikeln mit Preis")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: isAccessibilitySize ? .leading : .trailing, spacing: 3) {
                    Text(PriceFormatting.euro(market.total))
                        .font(.title3.bold().monospacedDigit())
                        .fixedSize(horizontal: true, vertical: false)
                    Text(market.isComplete ? "Geschätzt" : "Teilsumme")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
            }
            if isCheapest {
                Text("Günstigster vollständiger Warenkorb")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppColors.savings)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text("Quellen: \(Set(market.lines.map { $0.observation.source }).sorted().joined(separator: ", "))")
                if let oldest = market.lines.map({ $0.observation.observedAt }).min() {
                    Text("Stand: \(PriceFormatting.date(oldest)) · älteste Beobachtung")
                }
                if market.lines.contains(where: { $0.observation.isStale(at: .now) }) {
                    Label("möglicherweise veraltet", systemImage: "clock.badge.exclamationmark")
                        .foregroundStyle(.orange)
                }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}
