import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktzeile der Zeilen-Ansicht (Android `SearchResultRow`): weiße Karte mit Rand, Bild, Titel, Packung,
/// Preis in Tomate, Logo und Name der Kette sowie Datum. Die Korb-Aktion steht unter den Details.
/// Langes Drücken bietet „Favoriten“ an.
struct ProductListRow: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Zeile im Korb: der Knopf nimmt den Artikel nur heraus.
    var showListAction = false
    /// Zeigt genau diese Beobachtung, z. B. das Angebot (`OfferSort.deal(for:)`) statt des günstigsten Preises.
    var observation: PriceObservation? = nil

    private var isFavorite: Bool { model.favoriteIDs.contains(product.id) }

    var body: some View {
        VStack(alignment: .trailing, spacing: Metrics.Space.two) {
            Button { model.selectedProduct = product } label: {
                ProductRowContent(model: model, product: product, observation: observation)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("product.open.\(product.id)")
            .accessibilityLabel(ProductRowContent.accessibilityText(model: model, product: product, observation: observation))
            .accessibilityHint("Öffnet die Preise je Markt")
            ProductBasketButton(model: model, product: product, removesOnly: showListAction)
        }
        .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row)
        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
        .contextMenu {
            Button { model.toggleFavorite(product) } label: {
                Label(isFavorite ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen",
                      systemImage: isFavorite ? "heart.slash" : "heart")
            }
        }
        // In einer `List` bleibt die Zeile eine Karte auf der Seitenfarbe.
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
    }
}

/// Inhalt einer Produktzeile: Bild 56 pt, Titel fett, Packung mit Grundpreis gedämpft, Preis in Tomate,
/// darunter Logo und Name der Kette und rechts nur das Datum. Ohne Preis steht `emptyText`.
struct ProductRowContent: View {
    static let noPriceText = "Noch kein Preis beobachtet"

    let model: PriceListModel
    let product: GroceryProduct
    /// Gezeigte Beobachtung; ohne Angabe der günstigste Preis.
    var observation: PriceObservation? = nil
    var emptyText = ProductRowContent.noPriceText
    var searchKindLabel: String? = nil
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let best = observation ?? product.cheapestPrice()
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            ProductImage(url: product.imageURL, category: product.category, size: 56,
                         tile: ProductTileText(product: product))
            VStack(alignment: .leading, spacing: 3) {
                Text(product.name)
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
                let details = Self.details(product: product, best: best, searchKindLabel: searchKindLabel)
                if !details.isEmpty {
                    Text(details)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                if let match = model.alarmMatch(for: product) {
                    PriceAlarmBadge(observation: match)
                }
                if let best {
                    ProductPriceAmount(price: best, priceFont: .display(19))
                    marketLine(best)
                } else {
                    Text(emptyText)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .multilineTextAlignment(.leading)
        .contentShape(Rectangle())
    }

    /// „250 g · 7,96 € / kg“: Packung und Grundpreis des gezeigten Preises, soweit bekannt.
    static func details(product: GroceryProduct, best: PriceObservation?, searchKindLabel: String? = nil) -> String {
        var parts: [String] = []
        if !product.packageSize.isEmpty { parts.append(product.packageSize) }
        if let searchKindLabel { parts.append(searchKindLabel) }
        if let best, let unitPrice = best.unitPrice, let unit = best.unit {
            parts.append(PriceFormatting.unitPrice(unitPrice, unit: unit))
        }
        return parts.joined(separator: " · ")
    }

    private func marketLine(_ best: PriceObservation) -> some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
            : AnyLayout(HStackLayout(spacing: 6))
        return layout {
            HStack(spacing: 6) {
                StoreBadge(retailer: best.retailer, size: 22)
                Text(best.marketName)
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
                if model.origin == .demo { MetaTag("Demo") }
            }
            if !stacked { Spacer(minLength: 0) }
            ObservedDate(observation: best)
        }
    }

    /// VoiceOver-Text der Zeile: Titel, Preis, Kette, Datum und ob der Artikel im Korb liegt.
    static func accessibilityText(model: PriceListModel, product: GroceryProduct,
                                  observation: PriceObservation? = nil,
                                  emptyText: String = ProductRowContent.noPriceText,
                                  searchKindLabel: String? = nil) -> String {
        var parts = [ProductTile.title(for: product)]
        if let searchKindLabel { parts.append(searchKindLabel) }
        if let best = observation ?? product.cheapestPrice() {
            var price = PriceFormatting.euro(best.price)
            if let regularPrice = best.regularPrice, regularPrice > best.price {
                price += " statt \(PriceFormatting.euro(regularPrice))"
            }
            parts.append(price)
            if let offer = OfferPriceBadge.accessibilityText(for: best) { parts.append(offer) }
            parts.append("bei \(best.marketName)")
            if model.origin == .demo { parts.append("Demo-Preis") }
            parts.append(ObservedDate.accessibilityText(for: best))
        } else {
            parts.append(emptyText)
        }
        if model.shoppingIDs.contains(product.id) { parts.append(Wording.inBasket) }
        return parts.joined(separator: ", ")
    }
}

/// Separater Knopf unter den Details einer Zeile (Zeilen-Ansicht, Katalogartikel). Korb-Icon und Text erklären die
/// Aktion an Ort und Stelle. Kacheln nutzen stattdessen den runden `ProductCornerButton`.
struct ProductBasketButton: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Nimmt den Artikel nur aus dem Korb (Zeilen im Korb), statt umzuschalten.
    var removesOnly = false

    private var isInBasket: Bool { removesOnly || model.shoppingIDs.contains(product.id) }

    var body: some View {
        Button {
            if removesOnly {
                model.removeFromShopping(product)
            } else {
                model.toggleShopping(product)
            }
        } label: {
            Label(isInBasket ? Wording.inBasket : Wording.addToBasket, systemImage: isInBasket ? "checkmark" : "basket")
                .korbloText(13, .bold, relativeTo: .footnote)
                .multilineTextAlignment(.center)
                .foregroundStyle(isInBasket ? AppColors.inkSecondary : AppColors.ink)
                .padding(.horizontal, Metrics.Space.two)
                .padding(.vertical, Metrics.Space.one)
                .frame(minHeight: Metrics.touch)
                .background(isInBasket ? AppColors.tile : AppColors.butter, in: Capsule())
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(!model.canEditActiveBasket)
        .accessibilityLabel(isInBasket ? "\(product.name): \(Wording.removeFromBasket)" : Wording.addToBasketAction(product.name))
        .accessibilityValue(isInBasket ? Wording.inBasket : "")
        .accessibilityIdentifier("product.basket.\(product.id)")
    }
}

#Preview("Produktzeilen") {
    let model = PriceListModel(environment: .demo)
    ScrollView {
        LazyVStack(spacing: Metrics.Space.three) {
            ForEach(model.products) { product in
                ProductListRow(model: model, product: product)
            }
        }
        .padding(Metrics.page)
    }
    .background(AppColors.paper)
    .task { await model.loadIfNeeded() }
}
