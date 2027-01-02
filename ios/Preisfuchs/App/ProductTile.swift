import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktkarte des Konzepts „Markt“ (Android `ProductCard`) mit festen Fächern (docs/UX_V3_EINFACH.md, „Angebote
/// auf Produktkarten einheitlich“): Bild mit dem Angebotsfeld oben links, Name mit Platz für zwei Zeilen, Packung,
/// Preis in einer Zeile (Angebot in Aktion-Rot, daneben klein der Normalpreis durchgestrichen) und unten bündig der
/// Fuß mit Kette, „Demo“ und Datum. Nur bei Schriftgrößen der Bedienungshilfen brechen Name, Packung und Preis um.
/// Der Korb-Knopf sitzt rund oben rechts halb auf der Kartenkante (`ProductCornerButton`); die Karte hält darüber
/// Platz frei, damit er in Raster und Reihe weder abgeschnitten wird noch die Karte darüber berührt. Ohne Preis eine
/// ruhige Karte mit „Noch kein Preis“ und „Preis melden“. In Reihen zum Wischen 150 pt breit, im Raster
/// (`width: nil`) so breit wie die Spalte. Raster und Reihe machen alle Karten einer Reihe gleich hoch.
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
        // Wächst auf die Höhe der höchsten Karte der Reihe (`ProductRail`, `ProductGrid`); der Fuß bleibt unten.
        .frame(maxWidth: width == nil ? .infinity : nil, maxHeight: .infinity, alignment: .top)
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

    /// Name, Packung und Preis brechen nur bei Schriftgrößen der Bedienungshilfen um.
    private var wraps: Bool { dynamicTypeSize.isAccessibilitySize }

    private var isOffer: Bool { best.map { OfferPriceBadge.accessibilityText(for: $0) != nil } ?? false }

    private var content: some View {
        VStack(alignment: .leading, spacing: 6) {
            ProductImage(url: product.imageURL, category: product.category, size: 104,
                         tile: ProductTileText(product: product), fill: true, background: AppColors.card)
                .frame(height: 104)
                .overlay(alignment: .topLeading) {
                    // Angebotsfeld auf dem Bild, gegenüber dem Eckknopf; ohne Angebot kein Feld.
                    if let best, isOffer {
                        OfferPriceBadge(price: best)
                            .padding([.top, .leading], 8)
                    }
                }
            VStack(alignment: .leading, spacing: 2) {
                Text(product.name)
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                    .multilineTextAlignment(.leading)
                    .tileLines(2, wraps: wraps)
                // Packung in eigener Zeile; ohne Packungsangabe bleibt die Zeile leer, damit alle Preise gleich hoch stehen.
                Text(product.packageSize.isEmpty ? " " : product.packageSize)
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
                    .minimumScaleFactor(0.85)
                    .tileLines(1, wraps: wraps)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            price
            Spacer(minLength: 0)
            if let best { footer(for: best) }
        }
        .padding(10)
        .frame(maxHeight: .infinity, alignment: .top)
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    /// Preisfach: eine Zeile, beide Beträge auf derselben Grundlinie, ohne rosa Fläche.
    @ViewBuilder
    private var price: some View {
        if let best {
            let layout = wraps
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0))
                : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 6))
            layout {
                Text(PriceFormatting.euro(best.price))
                    .korbloDisplay(21)
                    .foregroundStyle(isOffer ? AppColors.offerPrice : AppColors.accent)
                    .lineLimit(1)
                    .fixedSize(horizontal: true, vertical: false)
                    .layoutPriority(1)
                if let regular = best.regularPrice, regular > best.price {
                    Text(PriceFormatting.euro(regular))
                        .strikethrough()
                        .korbloText(11, relativeTo: .caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Text("Noch kein Preis")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
                .tileLines(1, wraps: wraps)
        }
    }

    /// Fuß: Kette links, „Demo“ bei Beispieldaten, Datum rechts.
    @ViewBuilder
    private func footer(for best: PriceObservation) -> some View {
        let layout = wraps
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 4))
        layout {
            Text(best.marketName)
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(wraps ? nil : 1)
            if model.origin == .demo { MetaTag("Demo") }
            if !wraps { Spacer(minLength: 0) }
            ObservedDate(observation: best)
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
        // träge Reihe maß die Höhe zu knapp und schnitt Karten unten ab. `fixedSize` macht alle Karten so hoch wie
        // die höchste, damit jeder Fuß unten bündig steht.
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: Metrics.Space.three) {
                ForEach(products) { product in
                    ProductTile(model: model, product: product, width: min(tileWidth, 270), observation: observation?(product))
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, Metrics.page)
        }
        .scrollClipDisabled()
    }
}

/// Raster aus Produktkarten mit einer, zwei oder vier Spalten (Angebote, Suche und Kategorie in der Kachel-Ansicht). Über jeder Karte
/// steht Platz für ihren Eckknopf; zwischen Kartenfuß und dem Knopf der Karte darunter bleiben 12 pt. Jede Reihe ist
/// ein eigener Stapel, damit alle Karten gleich hoch sind (ein `LazyVGrid` lässt jede Karte bei ihrer Höhe).
struct ProductGrid: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    /// Welche Beobachtung die Karte zeigt (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    @ScaledMetric(relativeTo: .subheadline) private var minimumTileWidth: CGFloat = 164
    @State private var gridWidth: CGFloat = 0

    // Die verfügbare Breite ändert sich auch beim Verkleinern eines iPad-Fensters.
    // Bei 1, 2 und 4 Spalten endet nach dem achten Artikel jeweils eine Reihe.
    private var columns: Int {
        if dynamicTypeSize.prefersStackedLayout { return 1 }
        if gridWidth >= 4 * minimumTileWidth + 3 * Metrics.Space.three { return 4 }
        if gridWidth > 0 && gridWidth < 2 * minimumTileWidth + Metrics.Space.three { return 1 }
        return 2
    }

    var body: some View {
        let perRow = columns
        LazyVStack(spacing: Metrics.Space.three) {
            ForEach(Array(stride(from: 0, to: products.count, by: perRow)), id: \.self) { start in
                let row = products[start..<min(start + perRow, products.count)]
                HStack(alignment: .top, spacing: Metrics.Space.three) {
                    ForEach(row) { product in
                        ProductTile(model: model, product: product, width: nil, observation: observation?(product))
                    }
                    // Die letzte Karte bleibt halb breit, wenn ihr die Nachbarin fehlt.
                    ForEach(row.count..<perRow, id: \.self) { _ in
                        Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { gridWidth = $0 }
    }
}

private extension View {
    /// Feste Zeilenzahl mit reserviertem Platz (gleiche Fächer auf jeder Karte); bei Schriftgrößen der
    /// Bedienungshilfen ohne Grenze.
    @ViewBuilder
    func tileLines(_ count: Int, wraps: Bool) -> some View {
        if wraps {
            lineLimit(nil).fixedSize(horizontal: false, vertical: true)
        } else {
            lineLimit(count, reservesSpace: true)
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
