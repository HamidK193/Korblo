import PreisfuchsDomain
import SwiftUI

struct PriceObservationRow: View {
    let price: PriceObservation
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let isAccessibilitySize = dynamicTypeSize.isAccessibilitySize
        let layout = isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))

        layout {
            VStack(alignment: .leading, spacing: 5) {
                Text(price.marketName)
                    .font(.headline)
                // Bei Basics der konkrete Artikel hinter dem Preis, z. B. „Milbona Butter“.
                if let productName = price.productName, !productName.isEmpty {
                    Text(productName)
                        .font(.subheadline)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                Text(price.storeLocation)
                    .font(.caption)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: isAccessibilitySize ? .leading : .trailing, spacing: 4) {
                Text(PriceFormatting.euro(price.price))
                    .font(.title2.bold().monospacedDigit())
                    .fixedSize(horizontal: true, vertical: false)
                if let unitPrice = price.unitPrice, let unit = price.unit {
                    Text(PriceFormatting.unitPrice(unitPrice, unit: unit))
                        .font(.caption)
                        .foregroundStyle(AppColors.inkSecondary)
                        .multilineTextAlignment(isAccessibilitySize ? .leading : .trailing)
                }
                ObservedDate(observation: price)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

