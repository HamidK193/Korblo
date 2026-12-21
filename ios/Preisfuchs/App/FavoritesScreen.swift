import PreisfuchsDomain
import SwiftUI

/// Favoriten im Korb (Android `list-favorites`): je Produkt eine weiße Karte mit Bild, Preis, Kette und
/// Datum; rechts das Herz zum Entfernen, darunter der Knopf „In den Korb“. Der Kopf mit Überschrift und
/// Umschalter kommt von `ListScreen`.
struct FavoritesScreen: View {
    let model: PriceListModel

    private var products: [GroceryProduct] {
        model.favoriteProducts
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Metrics.Space.three) {
                let notices = ListScreenNotices(model: model)
                if !notices.isEmpty {
                    notices
                }
                if products.isEmpty {
                    emptyState
                } else {
                    Text("Behalte die Preise deiner Lieblingsprodukte im Blick. Für einen Wunschpreis setzt du im Produkt einen Preisalarm.")
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                    ForEach(products) { product in
                        FavoritesScreenRow(model: model, product: product)
                    }
                }
            }
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.two)
            .padding(.bottom, Metrics.Space.five)
        }
    }

    private var emptyState: some View {
        KorbloEmptyState("Noch keine Favoriten",
                         text: "Tippe im Produkt auf das Herz, um es hier zu speichern.",
                         systemImage: "heart") {
            Button(LocalizedStringKey(Wording.findProducts)) { model.selectedTab = .search }
                .buttonStyle(.korbloPrimaryCompact)
                .padding(.top, Metrics.Space.one)
                .accessibilityIdentifier("favorites.empty.findProducts")
        }
    }
}

/// Eine Favoriten-Karte: links öffnet ein Tipp das Produkt, rechts nimmt das Herz es aus den Favoriten,
/// unten rechts legt „In den Korb“ es in den Korb (oder nimmt es wieder heraus). Die drei Knöpfe sind
/// Geschwister, damit jeder für sich antippbar bleibt.
private struct FavoritesScreenRow: View {
    let model: PriceListModel
    let product: GroceryProduct

    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }

    var body: some View {
        VStack(alignment: .trailing, spacing: Metrics.Space.one) {
            HStack(alignment: .center, spacing: Metrics.Space.two) {
                Button {
                    model.selectedProduct = product
                } label: {
                    ProductRowContent(model: model, product: product)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("product.open.\(product.id)")
                .accessibilityLabel(ProductRowContent.accessibilityText(model: model, product: product))
                .accessibilityHint("Öffnet die Preise je Markt")
                removeButton
            }
            basketButton
        }
        .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row)
    }

    /// Sichtbares Herz (44 pt Tippfläche): nimmt das Produkt aus den Favoriten.
    private var removeButton: some View {
        Button {
            withAnimation(.snappy(duration: 0.2)) { model.toggleFavorite(product) }
        } label: {
            Image(systemName: "heart.fill")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(AppColors.accent)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(product.name): Aus Favoriten entfernen")
        .accessibilityIdentifier("favorites.remove.\(product.id)")
    }

    /// „In den Korb“ als Hauptaktion; liegt das Produkt schon im Korb, steht ruhig „Im Korb“ und ein
    /// Tipp nimmt es wieder heraus.
    @ViewBuilder
    private var basketButton: some View {
        if isInBasket {
            Button {
                model.toggleShopping(product)
            } label: {
                Label(LocalizedStringKey(Wording.inBasket), systemImage: "checkmark")
            }
            .buttonStyle(.korbloSecondaryCompact)
            .accessibilityLabel("\(product.name): \(Wording.removeFromBasket)")
            .accessibilityIdentifier("product.basket.\(product.id)")
        } else {
            Button {
                model.toggleShopping(product)
            } label: {
                Label(LocalizedStringKey(Wording.addToBasket), systemImage: "plus")
            }
            .buttonStyle(.korbloPrimaryCompact)
            .accessibilityLabel(Wording.addToBasketAction(product.name))
            .accessibilityIdentifier("product.basket.\(product.id)")
        }
    }
}
