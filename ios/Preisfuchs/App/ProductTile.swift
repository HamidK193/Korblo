import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktkarte des Konzepts „Markt“ (Android `ProductCard`): weiße Karte, Foto, „Name · Größe“, Preis in
/// Tomate, unten links die Kette und unten rechts nur das Datum („03.12.26“, AGENTS.md). Rabatt-Pille oben
/// links, rundes Plus für den Korb. In Reihen zum Wischen 150 pt breit, im Raster (`width: nil`) so breit
/// wie die Spalte.
struct ProductTile: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Feste Breite in Reihen; `nil` füllt die Spalte eines Rasters.
    var width: CGFloat? = 150
    /// Zeigt den Preis dieses Händlers (Markt-Ansicht) statt des günstigsten.
    var retailer: String? = nil
    /// Zeigt genau diese Beobachtung, z. B. das Angebot (`OfferSort.deal(for:)`) statt des günstigsten Preises.
    var observation: PriceObservation? = nil

    private var best: PriceObservation? {
        if let observation { return observation }
        if let retailer, let match = product.prices.first(where: { $0.normalizedRetailer == Chains.retailerKey(for: retailer) }) {
            return match
        }
        return product.cheapestPrice()
    }

    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }

    /// Titel der Karte: „Name · Größe“; ohne Packungsangabe nur der Name. Die Packung („20 × 0,5 l“) bricht nicht
    /// in sich um: geschützte Leerzeichen, der Text bleibt wie in den Daten.
    static func title(for product: GroceryProduct) -> String {
        guard !product.packageSize.isEmpty else { return product.name }
        let package = product.packageSize.replacingOccurrences(of: " ", with: "\u{00A0}")
        return "\(product.name) ·\u{00A0}\(package)"
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Button { model.selectedProduct = product } label: { content }
                .buttonStyle(.plain)
                .accessibilityIdentifier("product.open.\(product.id)")
                .accessibilityLabel(accessibilityText)
                .accessibilityHint("Öffnet die Preise je Markt")
                .accessibilityAction(named: isInBasket ? Wording.removeFromBasket : Wording.addToBasketAction) {
                    model.toggleShopping(product)
                }
            basketButton
                .padding(.trailing, 10)
                .padding(.top, 84)
        }
        .frame(width: width)
        .frame(maxWidth: width == nil ? .infinity : nil)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 6) {
            ProductImage(url: product.imageURL, category: product.category, size: 104,
                         tile: ProductTileText(product: product), fill: true, background: AppColors.card)
                .frame(height: 104)
                .overlay(alignment: .topLeading) {
                    if let best, let percent = OfferSort.discountPercent(best), percent > 0 {
                        KorbloPill("-\(percent) %", tone: .butter)
                    }
                }
            Text(Self.title(for: product))
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.ink)
                .lineLimit(2)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, minHeight: 34, alignment: .topLeading)
            if let best {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(PriceFormatting.euro(best.price))
                        .font(.display(21))
                        .foregroundStyle(AppColors.accent)
                        .fixedSize(horizontal: true, vertical: false)
                    if let regularPrice = best.regularPrice, regularPrice > best.price {
                        Text(PriceFormatting.euro(regularPrice))
                            .strikethrough()
                            .korbloText(11, relativeTo: .caption2)
                            .foregroundStyle(AppColors.inkSecondary)
                            .lineLimit(1)
                    }
                    // Beispielpreise sind am Preis markiert; unten bleibt Platz für Markt und Datum.
                    if model.origin == .demo {
                        Spacer(minLength: 0)
                        MetaTag("Demo")
                    }
                }
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(best.marketName)
                        .korbloText(11, relativeTo: .caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                    Spacer(minLength: 0)
                    ObservedDate(observation: best)
                }
            } else {
                Text("Noch kein Preis beobachtet")
                    .korbloText(11, relativeTo: .caption2)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .padding(10)
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    /// Rundes Plus (30 pt sichtbar, 44 pt Tippfläche); im Korb ein Haken auf Butter.
    private var basketButton: some View {
        Button { model.toggleShopping(product) } label: {
            Image(systemName: isInBasket ? "checkmark" : "plus")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(AppColors.accent)
                .frame(width: 30, height: 30)
                .background(isInBasket ? AppColors.butter : AppColors.soft, in: Circle())
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        // Sichtbar bleibt der Kreis an seinem Platz; die größere Tippfläche ragt nach außen.
        .padding(-(Metrics.touch - 30) / 2)
        .accessibilityLabel(isInBasket ? "\(product.name): \(Wording.removeFromBasket)" : Wording.addToBasketAction(product.name))
        .accessibilityIdentifier("product.basket.\(product.id)")
    }

    private var accessibilityText: String {
        var parts = [Self.title(for: product)]
        if let best {
            var price = PriceFormatting.euro(best.price)
            if let regularPrice = best.regularPrice, regularPrice > best.price {
                price += " statt \(PriceFormatting.euro(regularPrice))"
            }
            parts.append(price)
            parts.append("bei \(best.marketName)")
            if model.origin == .demo { parts.append("Demo-Preis") }
            parts.append(ObservedDate.accessibilityText(for: best))
        } else {
            parts.append("Noch kein Preis beobachtet")
        }
        if isInBasket { parts.append(Wording.inBasket) }
        return parts.joined(separator: ", ")
    }
}

/// Reihe von Produktkarten zum Wischen (Startseite, „Ähnliche Produkte“), mit Seitenrand 20 pt.
struct ProductRail: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: Metrics.Space.three) {
                ForEach(products) { product in
                    ProductTile(model: model, product: product, observation: observation?(product))
                }
            }
            .padding(.horizontal, Metrics.page)
        }
    }
}

/// Raster aus Produktkarten in zwei Spalten (Angebote, Suche und Kategorie in der Kachel-Ansicht).
struct ProductGrid: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil

    private let columns = [
        GridItem(.flexible(), spacing: Metrics.Space.three, alignment: .top),
        GridItem(.flexible(), spacing: Metrics.Space.three, alignment: .top),
    ]

    var body: some View {
        LazyVGrid(columns: columns, spacing: Metrics.Space.three) {
            ForEach(products) { product in
                ProductTile(model: model, product: product, width: nil, observation: observation?(product))
            }
        }
    }
}

#Preview("Produktkarten") {
    let model = PriceListModel(environment: .demo)
    ScrollView {
        VStack(alignment: .leading, spacing: 16) {
            ProductRail(model: model, products: Array(model.products.prefix(6)))
            ProductGrid(model: model, products: Array(model.products.prefix(4))).padding(.horizontal, Metrics.page)
        }
    }
    .background(AppColors.paper)
    .task { await model.loadIfNeeded() }
}
