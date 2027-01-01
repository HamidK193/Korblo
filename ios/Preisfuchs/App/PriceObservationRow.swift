import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Zeile der Rangliste „Preise je Markt“ (Android `PriceRanking`): Logo, Marktname fett, Zusatz gedämpft,
/// rechts der Preis, darunter „günstigster“ / „gleich günstig“ / „+0,20 €“ und nur das Datum (AGENTS.md).
/// Die Quelle steht nicht am Preis.
struct PriceObservationRow: View {
    let price: PriceObservation
    /// Günstigster Preis der Rangliste; nil außerhalb einer Rangliste (dann ohne Einordnung).
    var cheapest: Decimal? = nil
    /// Erste Zeile der Rangliste: Preis in Grün, „günstigster“.
    var isFirst = false
    /// Demo-Daten tragen die kleine Marke „Demo“.
    var isDemo = false
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.appLanguage) private var language

    /// „günstigster“, „gleich günstig“ oder der Abstand zum günstigsten Preis („+0,20 €“); nil ohne Rangliste.
    static func rankText(price: Decimal, cheapest: Decimal?, isFirst: Bool) -> String? {
        guard let cheapest else { return nil }
        if isFirst { return "günstigster" }
        let difference = PriceAlertText.cents(price - cheapest)
        return difference <= 0 ? "gleich günstig" : "+\(PriceFormatting.euro(difference))"
    }

    /// Laufzeit und Zugang des gezeigten Angebots, sofern vorhanden.
    static func offerText(for price: PriceObservation, language: AppLanguage = .de) -> String? {
        let parts = language.offerConditions(for: price)
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// Zusatz unter dem Marktnamen: Artikel hinter dem Preis (Basics), Ort und Grundpreis, Angebot.
    static func metaLines(for price: PriceObservation, language: AppLanguage = .de) -> [String] {
        var lines: [String] = []
        if let productName = price.productName?.trimmingCharacters(in: .whitespacesAndNewlines), !productName.isEmpty {
            lines.append(productName)
        }
        var parts: [String] = []
        let location = price.storeLocation.trimmingCharacters(in: .whitespacesAndNewlines)
        if !location.isEmpty { parts.append(location) }
        if let unitPrice = price.unitPrice, let unit = price.unit {
            parts.append(PriceFormatting.unitPrice(unitPrice, unit: unit))
        }
        if !parts.isEmpty { lines.append(parts.joined(separator: " · ")) }
        if let offer = offerText(for: price, language: language) { lines.append(offer) }
        return lines
    }

    /// Ganze Zeile für VoiceOver: Markt, Preis, Einordnung, Zusatz, volles Datum.
    static func accessibilityText(for price: PriceObservation, cheapest: Decimal?, isFirst: Bool,
                                  isDemo: Bool, now: Date = .now, language: AppLanguage = .de) -> String {
        var parts = [price.marketName, PriceFormatting.euro(price.price)]
        if let cheapest {
            let difference = PriceAlertText.cents(price.price - cheapest)
            if isFirst {
                parts.append(language.text("günstigster Preis"))
            } else if difference <= 0 {
                parts.append(language.text("gleich günstig"))
            } else {
                let format = "%@ mehr als der günstigste"
                parts.append(language.text(format, fallback: format, PriceFormatting.euro(difference)))
            }
        }
        if let regularPrice = price.regularPrice, regularPrice > price.price {
            parts.append(language.text("statt %@", fallback: "statt %@", PriceFormatting.euro(regularPrice)))
        }
        parts.append(contentsOf: metaLines(for: price, language: language))
        if !isFirst, let offer = OfferPriceBadge.accessibilityText(for: price, language: language) { parts.append(offer) }
        if isDemo { parts.append(language.text("Demo-Preis")) }
        parts.append(ObservedDate.accessibilityText(for: price, now: now, language: language))
        return parts.joined(separator: ", ")
    }

    var body: some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Metrics.Space.three))

        layout {
            market
            amount(alignment: stacked ? .leading : .trailing)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Self.accessibilityText(for: price, cheapest: cheapest, isFirst: isFirst, isDemo: isDemo, language: language))
    }

    private var market: some View {
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            StoreBadge(retailer: price.marketName, size: 44)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(price.marketName)
                        .korbloText(.label)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
                    if isDemo { MetaTag("Demo") }
                }
                ForEach(Self.metaLines(for: price, language: language), id: \.self) { line in
                    Text(line)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .multilineTextAlignment(.leading)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func amount(alignment: HorizontalAlignment) -> some View {
        let rank = Self.rankText(price: price.price, cheapest: cheapest, isFirst: isFirst)
        let highlighted = rank == "günstigster" || rank == "gleich günstig"
        return VStack(alignment: alignment, spacing: 1) {
            ProductPriceAmount(price: price, priceFont: .display(20),
                               normalColor: isFirst ? AppColors.savings : AppColors.ink, alignment: alignment,
                               offerStyle: isFirst ? .hidden : .tinted)
            if let rank {
                Text(language.text(rank))
                    .korbloText(highlighted ? .label : .body)
                    .foregroundStyle(highlighted ? AppColors.savings : AppColors.inkSecondary)
                    .lineLimit(1)
            }
            ObservedDate(observation: price)
        }
    }
}
