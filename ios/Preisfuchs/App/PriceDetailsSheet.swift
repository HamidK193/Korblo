import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Details zu einer Preisbeobachtung. Die Herkunft steht bewusst nicht am Preis
/// (Betreiberentscheidung 08.12.2026); Lizenzen nennt die Seite „Datenquellen“.
struct PriceDetailsSheet: View {
    let price: PriceObservation
    @Environment(\.dismiss) private var dismiss

    private var details: PriceSourceDetails { PriceSourceDetails(observation: price) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.Space.four) {
                    priceCard
                    factsCard
                    notes
                }
                .frame(maxWidth: 620, alignment: .leading)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.four)
            }
            .korbloScreen()
            .navigationTitle("Preisdetails")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Schließen") { dismiss() }
                }
            }
        }
        .presentationDragIndicator(.visible)
        .accessibilityIdentifier("priceDetails.sheet")
    }

    /// Preis groß in Butter, unten rechts nur das Datum.
    private var priceCard: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Kicker("Zu diesem Preis")
            Text(PriceFormatting.euro(price.price))
                .font(.displayBold(34))
                .foregroundStyle(AppColors.accent)
            HStack(alignment: .lastTextBaseline, spacing: Metrics.Space.two) {
                VStack(alignment: .leading, spacing: 2) {
                    if let unitPrice = price.unitPrice, let unit = price.unit {
                        Text(PriceFormatting.unitPrice(unitPrice, unit: unit))
                    }
                    if let regularPrice = price.regularPrice, regularPrice > price.price {
                        Text("statt \(PriceFormatting.euro(regularPrice))")
                    }
                }
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
                ObservedDate(observation: price)
            }
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.butter, in: RoundedRectangle(cornerRadius: Metrics.Radius.panel, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var factsCard: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            HStack(spacing: Metrics.Space.three) {
                StoreBadge(retailer: price.marketName, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Markt")
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                    Text(details.retailer)
                        .korbloText(15, .heavy, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                }
            }
            .accessibilityElement(children: .combine)
            ProductRowDivider(leading: 0)
            if let productName = price.productName, !productName.isEmpty {
                ProductFactRow(title: "Artikel", value: productName)
            }
            ProductFactRow(title: "Ort", value: details.location)
            ForEach(conditionLines, id: \.self) { line in
                Text(line)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloCard()
    }

    /// Gültigkeit und Bedingungen eines Angebots.
    private var conditionLines: [String] {
        var lines: [String] = []
        if price.isOfferPrice { lines.append("Angebot") }
        if let validity = details.validityText { lines.append(validity) }
        if let app = price.appRequirementText { lines.append(app) }
        return lines
    }

    private var notes: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text(PriceSourceDetails.disclaimer + " Im Markt kann der Preis abweichen.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
                .padding(Metrics.Inset.row)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(AppColors.tile, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            Text("Datenquellen und Lizenzen stehen im Profil unter „Datenquellen“.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .padding(.horizontal, Metrics.Space.one)
        }
    }
}
