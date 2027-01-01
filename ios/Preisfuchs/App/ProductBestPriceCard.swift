import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Karte „Günstigster Preis“ in Butter oder mit Angebotstönung: Preis groß, Grundpreis, Markt mit Logo
/// und Ort, unten rechts nur das Datum. Mit mehreren Märkten die Ersparnis gegenüber dem teuersten als
/// grüne Pille. Angebotsbedingungen (gültig bis …, App nötig) als Text.
struct ProductBestPriceCard: View {
    let best: PriceObservation
    /// Teuerster Vergleichspreis, wenn es mehrere Märkte gibt; sonst nil.
    var highest: Decimal? = nil
    var isDemo = false
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.appLanguage) private var language

    /// Ersparnis gegenüber dem teuersten Markt, auf Cent gerundet; nil ohne Unterschied.
    static func savings(best: Decimal, highest: Decimal?) -> Decimal? {
        guard let highest else { return nil }
        let difference = PriceAlertText.cents(highest - best)
        return difference > 0 ? difference : nil
    }

    /// Laufzeit und Zugang des gezeigten Angebots, sofern vorhanden.
    static func conditions(for price: PriceObservation, language: AppLanguage = .de) -> [String] {
        language.offerConditions(for: price)
    }

    private var savings: Decimal? { Self.savings(best: best.price, highest: highest) }
    private var isOffer: Bool { OfferPriceBadge.accessibilityText(for: best) != nil }
    private var regularPrice: Decimal? {
        guard let regularPrice = best.regularPrice, regularPrice > best.price else { return nil }
        return regularPrice
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Metrics.Radius.panel, style: .continuous)
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            priceBlock
            if let savings {
                KorbloPill(language.text("Du sparst bis zu %@", fallback: "Du sparst bis zu %@", PriceFormatting.euro(savings)), tone: .green)
            }
            marketLine
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isOffer ? AppColors.offerTint : .clear, in: shape)
        .background(isOffer ? AppColors.card : AppColors.butter, in: shape)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
        .accessibilityIdentifier("product.bestPrice")
    }

    private var priceBlock: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                Kicker("Günstigster Preis")
                if isDemo { MetaTag("Demo") }
            }
            ProductPriceAmount(price: best, priceFont: .displayBold(34), regularSize: 14, regularStyle: .subheadline,
                               offerStyle: .badgeOnly)
            if let unitPrice = best.unitPrice, let unit = best.unit {
                Text(PriceFormatting.unitPrice(unitPrice, unit: unit))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.ink)
            }
        }
    }

    /// Markt mit Logo und Ort, Bedingungen des Angebots, unten rechts das Datum.
    private var marketLine: some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let marketLayout = stacked
            ? AnyLayout(VStackLayout(alignment: .trailing, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(alignment: .bottom, spacing: Metrics.Space.three))
        return marketLayout {
            HStack(alignment: .bottom, spacing: Metrics.Space.three) {
                StoreBadge(retailer: best.marketName, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(best.marketName)
                        .korbloText(.label)
                        .foregroundStyle(AppColors.ink)
                    ForEach(detailLines, id: \.self) { line in
                        Text(line)
                            .korbloText(.body)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            ObservedDate(observation: best)
        }
    }

    /// Artikel hinter dem Preis (Basics), Ort, Bedingungen.
    private var detailLines: [String] {
        var lines: [String] = []
        if let productName = best.productName?.trimmingCharacters(in: .whitespacesAndNewlines), !productName.isEmpty {
            lines.append(productName)
        }
        let location = best.storeLocation.trimmingCharacters(in: .whitespacesAndNewlines)
        if !location.isEmpty { lines.append(location) }
        lines.append(contentsOf: Self.conditions(for: best, language: language))
        return lines
    }

    private var accessibilityText: String {
        var parts = [language.text("Günstigster Preis: %@ bei %@", fallback: "Günstigster Preis: %@ bei %@",
                                   PriceFormatting.euro(best.price), best.marketName)]
        if let regularPrice { parts.append(language.text("statt %@", fallback: "statt %@", PriceFormatting.euro(regularPrice))) }
        if let offer = OfferPriceBadge.accessibilityText(for: best, language: language) { parts.append(offer) }
        if let unitPrice = best.unitPrice, let unit = best.unit {
            parts.append(language.text("Grundpreis %@ pro %@", fallback: "Grundpreis %@ pro %@", PriceFormatting.euro(unitPrice), unit))
        }
        parts.append(contentsOf: detailLines)
        if let savings {
            let format = "Du sparst bis zu %@ gegenüber dem teuersten Markt"
            parts.append(language.text(format, fallback: format, PriceFormatting.euro(savings)))
        }
        if isDemo { parts.append(language.text("Demo-Preis")) }
        parts.append(ObservedDate.accessibilityText(for: best, language: language))
        return parts.joined(separator: ", ")
    }
}
