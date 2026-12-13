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

    /// „günstigster“, „gleich günstig“ oder der Abstand zum günstigsten Preis („+0,20 €“); nil ohne Rangliste.
    static func rankText(price: Decimal, cheapest: Decimal?, isFirst: Bool) -> String? {
        guard let cheapest else { return nil }
        if isFirst { return "günstigster" }
        let difference = PriceAlertText.cents(price - cheapest)
        return difference <= 0 ? "gleich günstig" : "+\(PriceFormatting.euro(difference))"
    }

    /// „Angebot · statt 1,99 € · gültig bis 14.12.2026 · Nur mit Händler-App“; nil beim Normalpreis.
    static func offerText(for price: PriceObservation) -> String? {
        var parts: [String] = []
        if price.isOfferPrice { parts.append("Angebot") }
        if let regularPrice = price.regularPrice, regularPrice > price.price {
            parts.append("statt \(PriceFormatting.euro(regularPrice))")
        }
        if let validity = PriceFormatting.validityText(price.validUntil) { parts.append(validity) }
        if let app = price.appRequirementText { parts.append(app) }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// Zusatz unter dem Marktnamen: Artikel hinter dem Preis (Basics), Ort und Grundpreis, Angebot.
    static func metaLines(for price: PriceObservation) -> [String] {
        var lines: [String] = []
        if let reference = price.convertedTo {
            lines.append(BasicProduct.priceNote(reference: reference, converted: true))
        }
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
        if let offer = offerText(for: price) { lines.append(offer) }
        return lines
    }

    /// Ganze Zeile für VoiceOver: Markt, Preis, Einordnung, Zusatz, volles Datum.
    static func accessibilityText(for price: PriceObservation, cheapest: Decimal?, isFirst: Bool,
                                  isDemo: Bool, now: Date = .now) -> String {
        var parts = [price.marketName, PriceFormatting.euro(price.price)]
        if let cheapest {
            let difference = PriceAlertText.cents(price.price - cheapest)
            if isFirst {
                parts.append("günstigster Preis")
            } else if difference <= 0 {
                parts.append("gleich günstig")
            } else {
                parts.append("\(PriceFormatting.euro(difference)) mehr als der günstigste")
            }
        }
        parts.append(contentsOf: metaLines(for: price))
        if isDemo { parts.append("Demo-Preis") }
        parts.append(ObservedDate.accessibilityText(for: price, now: now))
        return parts.joined(separator: ", ")
    }

    var body: some View {
        let isAccessibilitySize = dynamicTypeSize.isAccessibilitySize
        let layout = isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Metrics.Space.three))

        layout {
            market
            amount(alignment: isAccessibilitySize ? .leading : .trailing)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Self.accessibilityText(for: price, cheapest: cheapest, isFirst: isFirst, isDemo: isDemo))
    }

    private var market: some View {
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            StoreBadge(retailer: price.marketName, size: 44)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(price.marketName)
                        .korbloText(15, .heavy, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(2)
                    if isDemo { MetaTag("Demo") }
                }
                ForEach(Self.metaLines(for: price), id: \.self) { line in
                    Text(line)
                        .korbloText(12, relativeTo: .caption)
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
            Text(PriceFormatting.euro(price.price))
                .font(.display(20))
                .foregroundStyle(isFirst ? AppColors.savings : AppColors.ink)
                .fixedSize(horizontal: true, vertical: false)
            if let rank {
                Text(rank)
                    .korbloText(11, highlighted ? .heavy : .regular, relativeTo: .caption2)
                    .foregroundStyle(highlighted ? AppColors.savings : AppColors.inkSecondary)
                    .lineLimit(1)
            }
            ObservedDate(observation: price)
        }
    }
}
