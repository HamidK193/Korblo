import PreisfuchsDomain
import SwiftUI

/// Darstellung der Treffer in Suche, Angeboten und Kategorie: Kacheln in zwei Spalten oder Zeilen.
/// Die Wahl gilt für alle drei Seiten gemeinsam und bleibt gespeichert (docs/APP_ABGLEICH.md, 12.12.2026).
/// „Liste“ meint hier die Ansicht in Zeilen, nicht den Korb.
enum ResultLayout: String, CaseIterable, Sendable {
    case tiles, list

    /// Schlüssel für `@AppStorage`, gemeinsam für Suche, Angebote und Kategorie.
    static let storageKey = "korblo.resultLayout"
}

/// Umschalter Kacheln ↔ Zeilen: runder Knopf mit dem Symbol der anderen Ansicht (40 pt sichtbar, 44 pt Tippfläche).
struct ResultLayoutToggle: View {
    @Binding var layout: ResultLayout

    var body: some View {
        Button {
            layout = layout == .tiles ? .list : .tiles
        } label: {
            Image(systemName: layout == .tiles ? "list.bullet" : "square.grid.2x2")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(AppColors.ink)
                .frame(width: 40, height: 40)
                .background(AppColors.card, in: Circle())
                .overlay { Circle().strokeBorder(AppColors.border, lineWidth: 1) }
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(layout == .tiles ? Text("Als Liste zeigen") : Text("Als Kacheln zeigen"))
        .accessibilityIdentifier("results.layout")
    }
}

/// Treffer mit Preis in der gewählten Ansicht: Kacheln in zwei Spalten (`ProductGrid`) oder Zeilen (`ProductListRow`).
struct ProductResults: View {
    let model: PriceListModel
    let products: [GroceryProduct]
    let layout: ResultLayout
    /// Welche Beobachtung Kachel und Zeile zeigen (z. B. `{ OfferSort.deal(for: $0) }`); ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil
    var inlineOfferAd: OfferFeedAd? = nil

    private var productAfterAd: String? {
        guard inlineOfferAd != nil else { return nil }
        return OfferFeedAd.nextProduct(in: products)?.id
    }

    var body: some View {
        switch layout {
        case .tiles:
            ProductGrid(model: model, products: products, observation: observation,
                        inlineOfferAd: inlineOfferAd, productAfterAd: productAfterAd)
        case .list:
            LazyVStack(spacing: Metrics.Space.three) {
                ForEach(products) { product in
                    VStack(spacing: Metrics.Space.three) {
                        if let inlineOfferAd, product.id == productAfterAd {
                            OfferFeedAdCard(ad: inlineOfferAd)
                        }
                        ProductListRow(model: model, product: product, observation: observation?(product))
                    }
                }
            }
        }
    }
}

/// Beschriftung der kompakten Knöpfe und Menüs über den Treffern („Filter“, „Alle Märkte“, Sortierung):
/// Pille auf Kartenfarbe mit Rand, 40 pt hoch in einer 44-pt-Tippfläche. Die Aktion kommt vom umgebenden
/// `Button` oder `Menu`.
struct ResultControlLabel: View {
    let title: String
    var systemImage: String? = nil
    /// Zahl der gesetzten Filter als kleine Marke; ohne Zahl oder bei 0 steht nichts.
    var count: Int? = nil
    /// Pfeil nach unten für Menüs.
    var showsChevron = false
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        HStack(spacing: 6) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.system(size: 13, weight: .semibold))
                    .accessibilityHidden(true)
            }
            Text(LocalizedStringKey(title))
                .korbloText(.label)
                .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 1)
            if let count, count > 0 {
                Text("\(count)")
                    .korbloText(11, .heavy, relativeTo: .caption2)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 5)
                    .frame(minWidth: 18, minHeight: 18)
                    .background(AppColors.action, in: Capsule())
            }
            if showsChevron {
                Image(systemName: "chevron.down")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(AppColors.inkSecondary)
                    .accessibilityHidden(true)
            }
        }
        .foregroundStyle(AppColors.ink)
        .padding(.horizontal, Metrics.Inset.chipH)
        .frame(minHeight: 40)
        .background(AppColors.card, in: Capsule())
        .overlay { Capsule().strokeBorder(AppColors.border, lineWidth: 1) }
        .frame(minHeight: Metrics.touch)
        .contentShape(Rectangle())
    }
}

#Preview("Ansicht wählen") {
    let model = PriceListModel(environment: .demo)
    ScrollView {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                ResultControlLabel(title: "Filter", systemImage: "slider.horizontal.3", count: 2)
                ResultControlLabel(title: "Alle Märkte", showsChevron: true)
                Spacer()
                ResultLayoutToggle(layout: .constant(.tiles))
            }
            ProductResults(model: model, products: Array(model.products.prefix(4)), layout: .list)
        }
        .padding(Metrics.page)
    }
    .background(AppColors.paper)
    .task { await model.loadIfNeeded() }
}
