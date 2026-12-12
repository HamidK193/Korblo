import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Produktinfos“ auf der Produktseite für Barcode-Artikel: Bezeichnung, Nutri-Score, Siegel, Nährwerte je 100 g/ml,
/// Zutaten, Allergene und Spuren aus Open Food Facts (ODbL). Ohne Barcode, ohne Angaben oder bei Fehlern bleibt
/// der Abschnitt weg. Wie web/src/ProductInfoSection.tsx und die Android-Produktseite.
struct ProductInfoSection: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Abstand nach oben, nur wenn der Abschnitt etwas zeigt (leer nimmt er keinen Platz ein).
    var topSpacing: CGFloat = 0
    @State private var details: ProductDetails?

    /// Nur mit echtem Katalog; Demo-Produkte haben keine Katalog-IDs.
    private var service: ArticleSearchService? {
        guard model.canBrowseCatalog, let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else { return nil }
        return ArticleSearchService(config: config)
    }

    private var perUnit: String {
        product.packageSize.range(of: #"\d\s*(ml|l)\b"#, options: [.regularExpression, .caseInsensitive]) == nil
            ? "100 g" : "100 ml"
    }

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, details == nil ? 0 : topSpacing)
            .task(id: product.id) { await load() }
    }

    @ViewBuilder
    private var content: some View {
        if let details {
            VStack(alignment: .leading, spacing: Metrics.Space.three) {
                SectionHeader(title: "Produktinfos")
                card(details)
            }
            .accessibilityIdentifier("product.info")
        } else {
            // Unsichtbarer Platzhalter, damit `.task` auch ohne Inhalt läuft.
            Color.clear.frame(height: 0).accessibilityHidden(true)
        }
    }

    private func card(_ details: ProductDetails) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.four) {
            if let generic = details.genericName {
                Text(generic)
                    .korbloText(15, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
            }
            if details.nutriScore != nil || !details.labels.isEmpty {
                tags(details)
            }
            if !details.nutrition.isEmpty {
                nutritionTable(details.nutrition)
            }
            if let ingredients = details.ingredients {
                block("Zutaten", ingredients)
            }
            if !details.allergens.isEmpty {
                block("Allergene", "Enthält " + details.allergens.joined(separator: ", "))
            }
            if !details.traces.isEmpty {
                block("Kann Spuren enthalten von", details.traces.joined(separator: ", "))
            }
            Text("Produktdaten: Open Food Facts (ODbL), EAN \(details.gtin). Angaben ohne Gewähr – maßgeblich ist die Packung.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .padding(Metrics.Inset.card)
        .productPageCard()
    }

    /// Nutri-Score neutral, Siegel in Minze; bei vielen Siegeln zum Wischen.
    private func tags(_ details: ProductDetails) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                if let score = details.nutriScore {
                    KorbloPill("Nutri-Score \(score)", tone: .gray)
                }
                ForEach(details.labels, id: \.self) { label in
                    KorbloPill(label, tone: .green)
                }
            }
        }
    }

    private func nutritionTable(_ rows: [ProductDetails.NutritionRow]) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Kicker("Nährwerte je \(perUnit)")
            VStack(spacing: 0) {
                ForEach(rows) { row in
                    if row.id != rows.first?.id {
                        ProductRowDivider(leading: 0)
                    }
                    HStack(alignment: .firstTextBaseline) {
                        Text(row.label)
                            .korbloText(row.indented ? 13 : 14, relativeTo: .subheadline)
                            .foregroundStyle(row.indented ? AppColors.inkSecondary : AppColors.ink)
                            .padding(.leading, row.indented ? 12 : 0)
                        Spacer(minLength: Metrics.Space.two)
                        Text(row.value)
                            .korbloText(14, .semibold, relativeTo: .subheadline)
                            .foregroundStyle(AppColors.ink)
                            .monospacedDigit()
                    }
                    .padding(.vertical, Metrics.Space.two)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private func block(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Kicker(title)
            Text(text)
                .korbloText(14, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    @MainActor
    private func load() async {
        guard let service, let articleID = UUID(uuidString: product.id) else {
            details = nil
            return
        }
        details = try? await service.productDetails(articleID: articleID)
    }
}
