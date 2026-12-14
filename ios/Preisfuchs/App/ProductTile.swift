import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktkarte des Konzepts „Markt“ (Android `ProductCard`): weiße Karte, Foto, Name (höchstens zwei Zeilen),
/// Packung in eigener Zeile (nie abgeschnitten), Preis in Tomate mit rundem „+“ rechts daneben, unten links die
/// Kette und unten rechts nur das Datum („03.12.26“, AGENTS.md). Rabatt-Pille oben links. Ohne Preis eine ruhige
/// Karte mit „Noch kein Preis“ und „Preis melden“. In Reihen zum Wischen 150 pt breit, im Raster (`width: nil`)
/// so breit wie die Spalte.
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
        // Das „+“ liegt über der Karte an der Stelle des Platzhalters in der Preiszeile: so bleibt es ein eigener
        // Knopf (nicht Teil des Karten-Knopfs) und steht trotzdem neben dem Preis.
        .overlayPreferenceValue(BasketButtonAnchor.self) { anchor in
            GeometryReader { proxy in
                if let anchor {
                    let frame = proxy[anchor]
                    basketButton.position(x: frame.midX, y: frame.midY)
                }
            }
        }
        .frame(width: width)
        .frame(maxWidth: width == nil ? .infinity : nil)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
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
                .overlay(alignment: .topLeading) {
                    if let best, let percent = OfferSort.discountPercent(best), percent > 0 {
                        KorbloPill("-\(percent) %", tone: .butter)
                    }
                }
            // Platz für zwei Zeilen Name und die Packung; die Packung steht direkt unter dem Namen.
            VStack(alignment: .leading, spacing: 2) {
                Text(product.name)
                    .korbloText(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                if !product.packageSize.isEmpty {
                    // Packung in eigener Zeile und nie abgeschnitten, auch bei großer Schrift.
                    Text(product.packageSize)
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .topLeading)
            priceRow
            if let best {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(best.marketName)
                        .korbloText(11, relativeTo: .caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                    Spacer(minLength: 0)
                    ObservedDate(observation: best)
                }
            }
        }
        .padding(10)
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    /// Preis (mit Normalpreis durchgestrichen) oder „Noch kein Preis“, rechts der Platz für das „+“.
    private var priceRow: some View {
        HStack(alignment: .center, spacing: Metrics.Space.one) {
            if let best {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) { priceTexts(best) }
                    VStack(alignment: .leading, spacing: 0) { priceTexts(best) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                Text("Noch kein Preis")
                    .korbloText(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Color.clear
                .frame(width: 32, height: 32)
                .anchorPreference(key: BasketButtonAnchor.self, value: .bounds) { $0 }
        }
    }

    @ViewBuilder private func priceTexts(_ best: PriceObservation) -> some View {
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
            MetaTag("Demo")
        }
    }

    /// „Preis melden“ als Link unten in der Karte ohne Preis (44 pt hoch).
    private var reportLink: some View {
        Button { showsReport = true } label: {
            Text("Preis melden")
                .korbloText(13, .bold, relativeTo: .footnote)
                .underline()
                .foregroundStyle(AppColors.accent)
                .frame(maxWidth: .infinity, minHeight: Metrics.touch, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 10)
        .padding(.bottom, 2)
        .accessibilityLabel("Preis melden für \(product.name)")
        .accessibilityIdentifier("product.report.\(product.id)")
    }

    /// Rundes „+“ in Butter (32 pt sichtbar, 44 pt Tippfläche) wie Android; im Korb ein Haken auf Tomate.
    private var basketButton: some View {
        Button { model.toggleShopping(product) } label: {
            Image(systemName: isInBasket ? "checkmark" : "plus")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(isInBasket ? AppColors.onInverse : AppColors.ink)
                .frame(width: 32, height: 32)
                .background(isInBasket ? AppColors.accent : AppColors.butter, in: Circle())
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isInBasket ? "\(product.name): \(Wording.removeFromBasket)" : Wording.addToBasketAction(product.name))
        .accessibilityIdentifier("product.basket.\(product.id)")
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

/// Stelle des „+“ in der Preiszeile einer `ProductTile`.
private struct BasketButtonAnchor: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? { nil }
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) {
        value = value ?? nextValue()
    }
}

/// Reihe von Produktkarten zum Wischen (Startseite, „Ähnliche Produkte“), mit Seitenrand 20 pt.
struct ProductRail: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil

    var body: some View {
        // HStack statt LazyHStack: höchstens zwölf Karten, und die Reihe ist so hoch wie die höchste Karte. Die
        // träge Reihe maß die Höhe zu knapp, wenn der Normalpreis umbrach, und schnitt Karten unten ab.
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: Metrics.Space.three) {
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
