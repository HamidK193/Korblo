import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktkarte des Konzepts „Markt“ (Android `ProductCard`): weiße Karte, Foto, Name (höchstens zwei Zeilen),
/// Packung in eigener Zeile, Preis und Rabatt, Kette links und Datum rechts. Der Korb-Knopf sitzt rund oben rechts
/// halb auf der Kartenkante (`ProductCornerButton`); die Karte hält darüber Platz frei, damit er in Raster und Reihe
/// weder abgeschnitten wird noch die Karte darüber berührt. Ohne Preis eine ruhige Karte mit „Noch kein Preis“ und
/// „Preis melden“. In Reihen zum Wischen 150 pt breit, im Raster (`width: nil`) so breit wie die Spalte.
struct ProductTile: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Feste Breite in Reihen; `nil` füllt die Spalte eines Rasters.
    var width: CGFloat? = 150
    /// Zeigt den Preis dieses Händlers (Markt-Ansicht) statt des günstigsten.
    var retailer: String? = nil
    /// Zeigt genau diese Beobachtung, z. B. das Angebot (`OfferSort.deal(for:)`) statt des günstigsten Preises.
    var observation: PriceObservation? = nil
    @State private var showsReport = false
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var best: PriceObservation? {
        if let observation { return observation }
        if let retailer, let match = product.prices.first(where: { $0.normalizedRetailer == Chains.retailerKey(for: retailer) }) {
            return match
        }
        return product.cheapestPrice()
    }

    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }

    /// „Preis melden“ nur ohne Preis; Basics haben dafür keinen Weg (wie Android).
    private var offersReport: Bool { best == nil && !BasicProduct.isBasic(product) }

    /// Titel der Karte: „Name · Größe“; ohne Packungsangabe nur der Name. Die Packung („20 × 0,5 l“) bricht nicht
    /// in sich um: geschützte Leerzeichen, der Text bleibt wie in den Daten.
    static func title(for product: GroceryProduct) -> String {
        guard !product.packageSize.isEmpty else { return product.name }
        let package = product.packageSize.replacingOccurrences(of: " ", with: "\u{00A0}")
        return "\(product.name) ·\u{00A0}\(package)"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { model.selectedProduct = product } label: { content }
                .buttonStyle(.plain)
                .accessibilityIdentifier("product.open.\(product.id)")
                .accessibilityLabel(accessibilityText)
                .accessibilityHint("Öffnet die Preise je Markt")
                .accessibilityAction(named: isInBasket ? Wording.removeFromBasket : Wording.addToBasketAction) {
                    model.toggleShopping(product)
                }
            if offersReport {
                reportLink
            }
        }
        .frame(width: width)
        .frame(maxWidth: width == nil ? .infinity : nil)
        .korbloSurface()
        // Mitte des Knopfs auf der Oberkante, rechte Knopfkante 10 pt vor der rechten Kartenkante.
        .overlay(alignment: .topTrailing) {
            ProductCornerButton(model: model, product: product)
                .offset(x: -ProductCornerButton.trailingInset, y: -ProductCornerButton.overhang)
        }
        .padding(.top, ProductCornerButton.overhang)
        .sheet(isPresented: $showsReport) {
            PriceReportSheet(account: model.account, service: model.reportService)
                .presentationDragIndicator(.visible)
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 6) {
            ProductImage(url: product.imageURL, category: product.category, size: 104,
                         tile: ProductTileText(product: product), fill: true, background: AppColors.card)
                .frame(height: 104)
            // Platz für zwei Zeilen Name und die Packung; die Packung steht direkt unter dem Namen.
            VStack(alignment: .leading, spacing: 2) {
                Text(product.name)
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
                    .multilineTextAlignment(.leading)
                if !product.packageSize.isEmpty {
                    // Packung in eigener Zeile und nie abgeschnitten, auch bei großer Schrift.
                    Text(product.packageSize)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .topLeading)
            price
            if let best {
                let stacked = dynamicTypeSize.prefersStackedLayout
                let detailsLayout = stacked
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
                    : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 4))
                detailsLayout {
                    Text(best.marketName)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(stacked ? nil : 1)
                    if !stacked { Spacer(minLength: 0) }
                    ObservedDate(observation: best)
                }
            }
        }
        .padding(10)
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    @ViewBuilder
    private var price: some View {
        if let best {
            ProductPriceAmount(price: best, priceFont: .display(21), isDemo: model.origin == .demo)
        } else {
            Text("Noch kein Preis")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    /// „Preis melden“ als Link unten in der Karte ohne Preis (44 pt hoch).
    private var reportLink: some View {
        Button { showsReport = true } label: {
            Text("Preis melden")
                .korbloText(.label)
                .underline()
                .foregroundStyle(AppColors.accent)
                .frame(maxWidth: .infinity, minHeight: Metrics.touch, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 10)
        .accessibilityLabel("Preis melden für \(product.name)")
        .accessibilityIdentifier("product.report.\(product.id)")
    }

    private var accessibilityText: String {
        var parts = [product.name]
        if !product.packageSize.isEmpty { parts.append(product.packageSize) }
        if let best {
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
            parts.append("Noch kein Preis")
        }
        if isInBasket { parts.append(Wording.inBasket) }
        return parts.joined(separator: ", ")
    }
}

/// Reihe von Produktkarten zum Wischen (Startseite, „Ähnliche Produkte“), mit Seitenrand 20 pt. Jede Karte hält
/// oben Platz für ihren Eckknopf frei; er liegt damit innerhalb der Reihe und bleibt tippbar.
struct ProductRail: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil
    @ScaledMetric(relativeTo: .subheadline) private var tileWidth: CGFloat = 150

    var body: some View {
        // HStack statt LazyHStack: höchstens zwölf Karten, und die Reihe ist so hoch wie die höchste Karte. Die
        // träge Reihe maß die Höhe zu knapp, wenn der Normalpreis umbrach, und schnitt Karten unten ab.
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: Metrics.Space.three) {
                ForEach(products) { product in
                    ProductTile(model: model, product: product, width: min(tileWidth, 270), observation: observation?(product))
                }
            }
            .padding(.horizontal, Metrics.page)
        }
        .scrollClipDisabled()
    }
}

/// Raster aus Produktkarten in zwei Spalten (Angebote, Suche und Kategorie in der Kachel-Ansicht). Über jeder Karte
/// steht Platz für ihren Eckknopf; zwischen Kartenfuß und dem Knopf der Karte darunter bleiben 12 pt.
struct ProductGrid: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var columns: [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: Metrics.Space.three, alignment: .top),
              count: dynamicTypeSize.prefersStackedLayout ? 1 : 2)
    }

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
