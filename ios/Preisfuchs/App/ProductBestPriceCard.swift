import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Karte „Günstigster Preis“ in Butter (Android `BestPriceCard`): Preis groß, Grundpreis, Markt mit Logo
/// und Ort, unten rechts nur das Datum. Mit mehreren Märkten die Ersparnis gegenüber dem teuersten als
/// grüne Pille. Angebotsbedingungen (gültig bis …, App nötig) als Text.
struct ProductBestPriceCard: View {
    let best: PriceObservation
    /// Teuerster Vergleichspreis, wenn es mehrere Märkte gibt; sonst nil.
    var highest: Decimal? = nil
    var isDemo = false

    /// Ersparnis gegenüber dem teuersten Markt, auf Cent gerundet; nil ohne Unterschied.
    static func savings(best: Decimal, highest: Decimal?) -> Decimal? {
        guard let highest else { return nil }
        let difference = PriceAlertText.cents(highest - best)
        return difference > 0 ? difference : nil
    }

    /// Laufzeit und Zugang des gezeigten Angebots, sofern vorhanden.
    static func conditions(for price: PriceObservation) -> [String] {
        [PriceFormatting.validityText(price.validUntil), price.appRequirementText].compactMap { $0 }
    }

    private var savings: Decimal? { Self.savings(best: best.price, highest: highest) }
    private var regularPrice: Decimal? {
        guard let regularPrice = best.regularPrice, regularPrice > best.price else { return nil }
        return regularPrice
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            priceBlock
            if let savings {
                KorbloPill("Du sparst bis zu \(PriceFormatting.euro(savings))", tone: .green)
            }
            marketLine
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.butter, in: RoundedRectangle(cornerRadius: Metrics.Radius.panel, style: .continuous))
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
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
                    priceAmounts
                    OfferPriceBadge(price: best)
                }
                VStack(alignment: .leading, spacing: Metrics.Space.one) {
                    priceAmounts
                    OfferPriceBadge(price: best)
                }
            }
            if let unitPrice = best.unitPrice, let unit = best.unit {
                Text(PriceFormatting.unitPrice(unitPrice, unit: unit))
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
            }
        }
    }

    @ViewBuilder private var priceAmounts: some View {
        Text(PriceFormatting.euro(best.price))
            .font(.displayBold(34))
            .foregroundStyle(AppColors.accent)
            .fixedSize(horizontal: true, vertical: false)
        if let regularPrice {
            Text(PriceFormatting.euro(regularPrice))
                .strikethrough()
                .korbloText(14, relativeTo: .subheadline)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
        }
    }

    /// Markt mit Logo und Ort, Bedingungen des Angebots, unten rechts das Datum.
    private var marketLine: some View {
        HStack(alignment: .bottom, spacing: Metrics.Space.three) {
            StoreBadge(retailer: best.marketName, size: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(best.marketName)
                    .korbloText(15, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                ForEach(detailLines, id: \.self) { line in
                    Text(line)
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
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
        lines.append(contentsOf: Self.conditions(for: best))
        return lines
    }

    private var accessibilityText: String {
        var parts = ["Günstigster Preis: \(PriceFormatting.euro(best.price)) bei \(best.marketName)"]
        if let regularPrice { parts.append("statt \(PriceFormatting.euro(regularPrice))") }
        if let offer = OfferPriceBadge.accessibilityText(for: best) { parts.append(offer) }
        if let unitPrice = best.unitPrice, let unit = best.unit {
            parts.append("Grundpreis \(PriceFormatting.euro(unitPrice)) pro \(unit)")
        }
        parts.append(contentsOf: detailLines)
        if let savings {
            parts.append("Du sparst bis zu \(PriceFormatting.euro(savings)) gegenüber dem teuersten Markt")
        }
        if isDemo { parts.append("Demo-Preis") }
        parts.append(ObservedDate.accessibilityText(for: best))
        return parts.joined(separator: ", ")
    }
}
