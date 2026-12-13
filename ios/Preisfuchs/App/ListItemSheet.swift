import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Kleines Blatt für einen Artikel im Korb (Android `listen-artikel`): der Preis im Markt des Einkaufsplans,
/// die Menge mit Minus und Plus, die Preise in allen Märkten und das Entfernen.
struct ListItemSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
    @State private var showingPrices = false

    private var item: ListPlan.Item? { model.listPlan?.items.first { $0.id == product.id } }
    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }
    private var quantity: Int { model.shoppingProgress.quantity(for: product.id) }
    /// Basics: Preis für die Vergleichsmenge des Typs („je 250 g“), nicht für die Packung des Artikels.
    private var priceBasis: String {
        BasicProduct.isBasic(product) && !product.packageSize.isEmpty ? "je \(product.packageSize)" : "je Packung"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                heading
                priceCard
                quantityCard
                actions
            }
            .padding(Metrics.page)
        }
        .korbloScreen()
        // Liegt der Artikel nicht mehr im Korb (z. B. auf der Produktseite entfernt), schließt das Blatt;
        // mit offener Produktseite erst, wenn diese zu ist.
        .onChange(of: model.shoppingIDs) {
            if !isInBasket && !showingPrices { dismiss() }
        }
        .sheet(isPresented: $showingPrices, onDismiss: {
            if !isInBasket { dismiss() }
        }) {
            // Ganze Produktseite wie überall in der App.
            ProductDetailSheet(model: model, product: model.products.first { $0.id == product.id } ?? product)
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
        }
    }

    private var heading: some View {
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            ProductImage(url: product.imageURL, category: product.category, size: 64,
                         tile: ProductTileText(product: product))
            Text(ProductTile.title(for: product))
                .font(.display(21))
                .foregroundStyle(AppColors.ink)
                .lineLimit(3)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
        }
    }

    /// Der Preis im Markt des Einkaufsplans: Logo, Kette, bei Basics der Artikel dahinter; rechts der
    /// Preis in Fredoka und darunter nur das Datum der Beobachtung.
    @ViewBuilder
    private var priceCard: some View {
        if let item, let observation = item.observation {
            HStack(alignment: .center, spacing: Metrics.Space.three) {
                StoreBadge(retailer: item.storeID ?? observation.retailer, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(observation.marketName)
                        .korbloText(15, .heavy, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                    // Bei Basics der Artikel hinter dem Preis, damit Name, Packung und Preis zusammenpassen.
                    if let article = observation.productName, !article.isEmpty {
                        Text(article)
                            .korbloText(12, relativeTo: .caption)
                            .foregroundStyle(AppColors.inkSecondary)
                            .lineLimit(2)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(PriceFormatting.euro(observation.price))
                        .font(.display(20, relativeTo: .headline))
                        .foregroundStyle(AppColors.accent)
                    Text(priceBasis)
                        .korbloText(11, relativeTo: .caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                    ObservedDate(observation: observation)
                }
                .fixedSize()
            }
            .korbloCard(radius: Metrics.Radius.row)
            .accessibilityElement(children: .combine)
        } else {
            Text("In deinem Markt noch kein Preis")
                .korbloText(14, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.warning)
                .frame(maxWidth: .infinity, alignment: .leading)
                .korbloCard(radius: Metrics.Radius.row)
        }
    }

    /// Menge mit Minus und Plus, rechts die Zeilensumme („zusammen ca.“, eine Schätzung).
    private var quantityCard: some View {
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Kicker("Menge")
                // Das Blatt schließt sich selbst, sobald der Artikel nicht mehr im Korb liegt (`onChange` oben).
                ListQuantityStepper(productID: product.id, productName: product.name, quantity: quantity,
                                    height: Metrics.touch, remove: { model.removeFromShopping(product) }) { newQuantity in
                    model.setShoppingQuantity(newQuantity, for: product.id)
                }
            }
            Spacer(minLength: Metrics.Space.two)
            if let total = item?.lineTotal {
                VStack(alignment: .trailing, spacing: 2) {
                    Text("zusammen ca.")
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                    Text(PriceFormatting.euro(total))
                        .font(.display(24, relativeTo: .title2))
                        .foregroundStyle(AppColors.ink)
                }
                .fixedSize()
                .accessibilityElement(children: .combine)
            }
        }
        .korbloCard(radius: Metrics.Radius.row)
    }

    private var actions: some View {
        VStack(spacing: Metrics.Space.one) {
            Button("Preise in allen Märkten") { showingPrices = true }
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("list.item.prices")
            Button {
                model.removeFromShopping(product)
                dismiss()
            } label: {
                Label(Wording.removeFromBasket, systemImage: "trash")
                    .korbloText(15, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.accent)
                    .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("list.item.remove")
        }
    }
}
