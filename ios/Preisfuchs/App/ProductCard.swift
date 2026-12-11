import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct ProductCard: View {
    let product: GroceryProduct
    let isFavorite: Bool
    let isInList: Bool
    var alarmObservation: PriceObservation? = nil
    let openProduct: () -> Void
    let toggleFavorite: () -> Void
    let toggleShopping: () -> Void
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var bestPrice: PriceObservation? { product.cheapestPrice() }

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Button(action: openProduct) {
                HStack(alignment: .top, spacing: 10) {
                    ProductImage(url: product.imageURL, category: product.category, size: 54,
                         tile: ProductTileText(product: product))
                    VStack(alignment: .leading, spacing: 6) {
                        titleAndPrice
                        if let bestPrice {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(bestPrice.marketName) · \(bestPrice.storeLocation)")
                                    .font(.caption.weight(.semibold))
                                Spacer(minLength: 0)
                                ObservedDate(observation: bestPrice)
                            }
                        } else {
                            Text("Kein beobachteter Preis")
                                .font(.caption)
                                .foregroundStyle(AppColors.inkSecondary)
                        }
                        if let alarmObservation {
                            PriceAlarmBadge(observation: alarmObservation)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .accessibilityIdentifier("product.open.\(product.id)")
            .accessibilityHint("Öffnet die Preisbeobachtungen je Markt")

            VStack(spacing: 0) {
                Button(action: toggleShopping) {
                    Image(systemName: isInList ? "checkmark" : "plus")
                        .font(.body.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .foregroundStyle(isInList ? AppColors.accent : Color.white)
                        .background(isInList ? AppColors.soft : AppColors.action, in: RoundedRectangle(cornerRadius: 12))
                }
                .accessibilityLabel(isInList ? "Von der Liste entfernen" : "Auf die Liste")

                Button(action: toggleFavorite) {
                    Image(systemName: isFavorite ? "heart.fill" : "heart")
                        .frame(width: 44, height: 44)
                        .foregroundStyle(isFavorite ? AppColors.accent : AppColors.inkSecondary)
                        .contentShape(.rect)
                }
                .accessibilityLabel(isFavorite ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen")
            }
        }
        .buttonStyle(.plain)
        .padding(12)
        .foregroundStyle(AppColors.ink)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: 16))
        .overlay {
            RoundedRectangle(cornerRadius: 16)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
    }

    private var titleAndPrice: some View {
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 5))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 8))

        return layout {
            VStack(alignment: .leading, spacing: 3) {
                Text(product.name).font(.headline)
                if !product.packageSize.isEmpty {
                    Text(product.packageSize).font(.subheadline).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let bestPrice {
                VStack(alignment: dynamicTypeSize.isAccessibilitySize ? .leading : .trailing, spacing: 3) {
                    Text(PriceFormatting.euro(bestPrice.price))
                        .font(.title3.bold().monospacedDigit())
                        .fixedSize(horizontal: true, vertical: false)
                        .foregroundStyle(bestPrice.offerType == "sale" ? AppColors.accent : AppColors.ink)
                    if let unitPrice = bestPrice.unitPrice, let unit = bestPrice.unit {
                        Text(PriceFormatting.unitPrice(unitPrice, unit: unit))
                            .font(.caption2)
                            .foregroundStyle(AppColors.inkSecondary)
                            .multilineTextAlignment(dynamicTypeSize.isAccessibilitySize ? .leading : .trailing)
                    }
                    if bestPrice.offerType == "sale" {
                        Text("Angebot")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(AppColors.accent)
                    }
                }
            }
        }
    }
}

#Preview("Produktkarte mit Demo-Beobachtung") {
    if let product = try? DemoPriceService().loadProducts().first {
        ProductCard(product: product, isFavorite: false, isInList: false, openProduct: {}, toggleFavorite: {}, toggleShopping: {})
            .padding()
    }
}
