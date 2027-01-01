import PreisfuchsDomain
import SwiftUI

/// „Preise je Markt“ (Android `PriceRanking`): weiße Karte, je Markt eine Zeile, günstigster zuerst.
/// Tippen auf eine Zeile öffnet die Preisdetails. Die Rangliste ist nie käuflich: Hier steht nie eine Anzeige.
struct ProductPriceRanking: View {
    @Environment(\.appLanguage) private var language
    /// Vergleichspreise je Markt in der Reihenfolge von `sorted(_:)`.
    let prices: [PriceObservation]
    var isDemo = false
    let showDetails: (PriceObservation) -> Void

    /// Nach Preis, bei Gleichstand nach Marktname (dann nach Kennung, damit die Reihenfolge fest bleibt).
    static func sorted(_ prices: [PriceObservation]) -> [PriceObservation] {
        prices.sorted { left, right in
            if left.price != right.price { return left.price < right.price }
            let order = left.marketName.localizedStandardCompare(right.marketName)
            if order != .orderedSame { return order == .orderedAscending }
            return left.id < right.id
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(prices) { price in
                if price.id != prices.first?.id {
                    ProductRowDivider(leading: 0)
                }
                row(price)
            }
        }
        .padding(.horizontal, Metrics.Inset.row)
        .padding(.vertical, Metrics.Space.one)
        .productPageCard(radius: Metrics.Radius.panel)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("product.priceList")
    }

    private func row(_ price: PriceObservation) -> some View {
        let isFirst = price.id == prices.first?.id
        let cheapest = prices.first?.price
        return VStack(spacing: 0) {
            Button {
                showDetails(price)
            } label: {
                PriceObservationRow(price: price, cheapest: cheapest, isFirst: isFirst, isDemo: isDemo)
                    .padding(.vertical, 11)
                    .frame(minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(PriceObservationRow.accessibilityText(for: price, cheapest: cheapest,
                                                                      isFirst: isFirst, isDemo: isDemo, language: language))
            .accessibilityHint("Öffnet die Details zu diesem Preis")
            .accessibilityIdentifier("observation.\(price.id).details")
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("observation.\(price.id)")
    }
}
