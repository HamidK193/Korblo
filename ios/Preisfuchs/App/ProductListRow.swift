import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktzeile der Zeilen-Ansicht (Android `SearchResultRow`): weiße Karte mit Rand, Bild, Titel, Packung,
/// Preis in Tomate, Logo und Name der Kette, unten rechts nur das Datum („03.12.26“, AGENTS.md) und ein
/// rundes Plus für den Korb. Langes Drücken bietet „Favoriten“ an.
struct ProductListRow: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Zeile im Korb: statt des Plus ein Haken, der den Artikel nur herausnimmt (kein Umschalten).
    var showListAction = false
    /// Zeigt genau diese Beobachtung, z. B. das Angebot (`OfferSort.deal(for:)`) statt des günstigsten Preises.
    var observation: PriceObservation? = nil

    private var isFavorite: Bool { model.favoriteIDs.contains(product.id) }

    var body: some View {
        HStack(alignment: .center, spacing: Metrics.Space.two) {
            Button { model.selectedProduct = product } label: {
                ProductRowContent(model: model, product: product, observation: observation)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("product.open.\(product.id)")
            .accessibilityLabel(ProductRowContent.accessibilityText(model: model, product: product, observation: observation))
            .accessibilityHint("Öffnet die Preise je Markt")
            ProductRowBasketButton(model: model, product: product, removesOnly: showListAction)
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

    var body: some View {
        let best = observation ?? product.cheapestPrice()
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            ProductImage(url: product.imageURL, category: product.category, size: 56,
                         tile: ProductTileText(product: product))
            VStack(alignment: .leading, spacing: 3) {
                Text(product.name)
                    .korbloText(15, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(2)
                let details = Self.details(product: product, best: best)
                if !details.isEmpty {
                    Text(details)
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(1)
                }
                if let match = model.alarmMatch(for: product) {
                    PriceAlarmBadge(observation: match)
                }
                if let best {
                    priceLine(best)
                    marketLine(best)
                } else {
                    Text(emptyText)
                        .korbloText(12, .semibold, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .multilineTextAlignment(.leading)
        .contentShape(Rectangle())
    }

    /// „250 g · 7,96 € / kg“: Packung und Grundpreis des gezeigten Preises, soweit bekannt.
    static func details(product: GroceryProduct, best: PriceObservation?) -> String {
        var parts: [String] = []
        if !product.packageSize.isEmpty { parts.append(product.packageSize) }
        if let best, let unitPrice = best.unitPrice, let unit = best.unit {
            parts.append(PriceFormatting.unitPrice(unitPrice, unit: unit))
        }
        return parts.joined(separator: " · ")
    }

    private func priceLine(_ best: PriceObservation) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                priceAmounts(best)
                OfferPriceBadge(price: best)
            }
            VStack(alignment: .leading, spacing: Metrics.Space.one) {
                priceAmounts(best)
                OfferPriceBadge(price: best)
            }
        }
    }

    @ViewBuilder private func priceAmounts(_ best: PriceObservation) -> some View {
        Text(PriceFormatting.euro(best.price))
            .font(.display(19))
            .foregroundStyle(AppColors.accent)
            .fixedSize(horizontal: true, vertical: false)
        if let regularPrice = best.regularPrice, regularPrice > best.price {
            Text(PriceFormatting.euro(regularPrice))
                .strikethrough()
                .korbloText(11, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
        }
    }

    private func marketLine(_ best: PriceObservation) -> some View {
        HStack(alignment: .center, spacing: 6) {
            StoreBadge(retailer: best.retailer, size: 22)
            Text(best.marketName)
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
            if model.origin == .demo { MetaTag("Demo") }
            Spacer(minLength: 0)
            ObservedDate(observation: best)
        }
    }

    /// VoiceOver-Text der Zeile: Titel, Preis, Kette, Datum und ob der Artikel im Korb liegt.
    static func accessibilityText(model: PriceListModel, product: GroceryProduct,
                                  observation: PriceObservation? = nil,
                                  emptyText: String = ProductRowContent.noPriceText) -> String {
        var parts = [ProductTile.title(for: product)]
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

/// Rundes Plus für den Korb (36 pt sichtbar, 44 pt Tippfläche) auf Butter; im Korb ein Haken auf Tomate.
struct ProductRowBasketButton: View {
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
            // Wie die Kachel und Android: „+“ auf Butter, im Korb ein Haken auf Tomate.
            Image(systemName: isInBasket ? "checkmark" : "plus")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(isInBasket ? AppColors.onInverse : AppColors.ink)
                .frame(width: 36, height: 36)
                .background(isInBasket ? AppColors.accent : AppColors.butter, in: Circle())
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isInBasket ? "\(product.name): \(Wording.removeFromBasket)" : Wording.addToBasketAction(product.name))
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
