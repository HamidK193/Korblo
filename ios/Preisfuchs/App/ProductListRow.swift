import PreisfuchsDomain
import SwiftUI

struct ProductListRow: View {
    let model: PriceListModel
    let product: GroceryProduct
    var showListAction = false

    private var bestPrice: PriceObservation? { product.cheapestPrice() }
    private var isFavorite: Bool { model.favoriteIDs.contains(product.id) }

    var body: some View {
        HStack(spacing: 12) {
            Button { model.selectedProduct = product } label: {
                HStack(alignment: .top, spacing: 12) {
                    ProductImage(url: product.imageURL, category: product.category, size: 48)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(product.name).font(.subheadline.weight(.semibold))
                        Text(product.packageSize).font(.caption).foregroundStyle(AppColors.inkSecondary)
                        if let match = model.priceAlarms.matches[product.id] {
                            PriceAlarmBadge(observation: match)
                        }
                        if let bestPrice {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(bestPrice.retailer) · \(PriceFormatting.euro(bestPrice.price))")
                                    .font(.caption)
                                Spacer(minLength: 0)
                                ObservedDate(observation: bestPrice)
                            }
                        } else {
                            Text("Noch kein Preis beobachtet").font(.caption).foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("product.open.\(product.id)")
            if showListAction {
                Button { model.toggleShopping(product) } label: {
                    Image(systemName: "checkmark.circle.fill").frame(minWidth: 44, minHeight: 44)
                }
                .accessibilityLabel("Von der Einkaufsliste entfernen")
            } else {
                Button { model.toggleFavorite(product) } label: {
                    Image(systemName: isFavorite ? "heart.fill" : "heart")
                        .frame(minWidth: 44, minHeight: 44)
                        .foregroundStyle(isFavorite ? AppColors.accent : AppColors.inkSecondary)
                        .contentShape(.rect)
                }
                // Wie auf der Produktkarte: Der Zustand steckt im Namen der Aktion.
                .accessibilityLabel(isFavorite ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen")
            }
        }
        .buttonStyle(.plain)
        .padding(.vertical, 5)
        .listRowBackground(AppColors.card)
    }
}
