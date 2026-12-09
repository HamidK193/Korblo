import PreisfuchsDomain
import SwiftUI

/// Kleines Blatt für eine Zeile der Liste: Menge, Preise in allen Märkten, entfernen.
struct ListItemSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
    @State private var showingPrices = false

    private var item: ListPlan.Item? { model.listPlan?.items.first { $0.id == product.id } }
    private var quantity: Binding<Int> {
        Binding(
            get: { model.shoppingProgress.quantity(for: product.id) },
            set: { model.shoppingProgress.setQuantity($0, for: product.id) }
        )
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top, spacing: 12) {
                    ProductImage(url: product.imageURL, category: product.category, size: 56)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(product.name) · \(product.packageSize)")
                            .font(.title3.bold())
                            .lineLimit(3)
                        if let observation = item?.observation {
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text("\(observation.retailer) · \(PriceFormatting.euro(observation.price)) je Packung")
                                    .font(.subheadline)
                                    .foregroundStyle(AppColors.inkSecondary)
                                ObservedDate(observation: observation)
                            }
                        } else {
                            Text("In deinem Markt noch kein Preis")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(AppColors.accent)
                        }
                    }
                }

                Stepper(value: quantity, in: 1...99) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Menge: \(quantity.wrappedValue)").font(.headline)
                        if let total = item?.lineTotal {
                            Text("zusammen ca. \(PriceFormatting.euro(total))")
                                .font(.subheadline.monospacedDigit())
                                .foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                }

                Button {
                    showingPrices = true
                } label: {
                    Label("Preise in allen Märkten", systemImage: "list.bullet")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.bordered)
                .tint(AppColors.accent)

                Button(role: .destructive) {
                    model.toggleShopping(product)
                    dismiss()
                } label: {
                    Text("Von der Liste entfernen")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(AppColors.accent)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .accessibilityIdentifier("list.item.remove")
            }
            .padding(20)
        }
        .korbloScreen()
        .sheet(isPresented: $showingPrices) {
            ProductDetailSheet(model: model, product: model.products.first { $0.id == product.id } ?? product)
                .presentationDetents([.fraction(0.6), .large])
                .presentationDragIndicator(.visible)
        }
    }
}
