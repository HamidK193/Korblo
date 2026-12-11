import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Kleines Blatt für eine Zeile der Liste: Menge, Preise in allen Märkten, entfernen.
struct ListItemSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
    @State private var showingPrices = false

    private var item: ListPlan.Item? { model.listPlan?.items.first { $0.id == product.id } }
    private var isOnList: Bool { model.shoppingIDs.contains(product.id) }
    private var quantity: Binding<Int> {
        Binding(
            get: { model.shoppingProgress.quantity(for: product.id) },
            set: { model.setShoppingQuantity($0, for: product.id) }
        )
    }
    /// Basics: Preis für die Vergleichsmenge des Typs („je 250 g“), nicht für die Packung des Artikels.
    private var priceBasis: String {
        BasicProduct.isBasic(product) && !product.packageSize.isEmpty ? "je \(product.packageSize)" : "je Packung"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top, spacing: 12) {
                    ProductImage(url: product.imageURL, category: product.category, size: 56,
                         tile: ProductTileText(product: product))
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(product.name) · \(product.packageSize)")
                            .font(.title3.bold())
                            .lineLimit(3)
                        if let observation = item?.observation {
                            // Bei Basics der Artikel hinter dem Preis, damit Name, Packung und Preis zusammenpassen.
                            if let article = observation.productName, !article.isEmpty {
                                Text(article)
                                    .font(.subheadline)
                                    .foregroundStyle(AppColors.inkSecondary)
                            }
                            HStack(alignment: .firstTextBaseline, spacing: 6) {
                                Text("\(observation.marketName) · \(PriceFormatting.euro(observation.price)) \(priceBasis)")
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
                    model.removeFromShopping(product)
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
        // Steht der Artikel nicht mehr auf der Liste (z. B. im Produkt-Blatt entfernt), schließt das Blatt;
        // mit offenem Produkt-Blatt erst, wenn dieses zu ist.
        .onChange(of: model.shoppingIDs) {
            if !isOnList && !showingPrices { dismiss() }
        }
        .sheet(isPresented: $showingPrices, onDismiss: {
            if !isOnList { dismiss() }
        }) {
            ProductDetailSheet(model: model, product: model.products.first { $0.id == product.id } ?? product)
                .presentationDetents([.fraction(0.6), .large])
                .presentationDragIndicator(.visible)
        }
    }
}
