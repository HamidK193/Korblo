import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Produktinfos“ im Produktblatt für Barcode-Artikel: Bezeichnung, Nutri-Score, Siegel, Nährwerte je 100 g/ml,
/// Zutaten, Allergene und Spuren aus Open Food Facts (ODbL). Ohne Barcode, ohne Angaben oder bei Fehlern bleibt
/// der Abschnitt weg. Wie web/src/ProductInfoSection.tsx und die Android-Produktseite.
struct ProductInfoSection: View {
    let model: PriceListModel
    let product: GroceryProduct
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
            .task(id: product.id) { await load() }
    }

    @ViewBuilder
    private var content: some View {
        if let details {
            VStack(alignment: .leading, spacing: 12) {
                Text("Produktinfos")
                    .font(.title3.bold())
                    .accessibilityAddTraits(.isHeader)
                if let generic = details.genericName {
                    Text(generic).font(.subheadline)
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
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
            }
            .accessibilityIdentifier("product.info")
        } else {
            // Unsichtbarer Platzhalter, damit `.task` auch ohne Inhalt läuft.
            Color.clear.frame(height: 0).accessibilityHidden(true)
        }
    }

    private func tags(_ details: ProductDetails) -> some View {
        HStack(spacing: 6) {
            if let score = details.nutriScore {
                tag("Nutri-Score \(score)")
            }
            ForEach(details.labels, id: \.self) { tag($0) }
        }
    }

    private func tag(_ text: String) -> some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(AppColors.soft, in: Capsule())
    }

    private func nutritionTable(_ rows: [ProductDetails.NutritionRow]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Nährwerte je \(perUnit)").font(.subheadline.weight(.semibold))
            VStack(spacing: 0) {
                ForEach(rows) { row in
                    HStack {
                        Text(row.label)
                            .font(row.indented ? .footnote : .subheadline)
                            .foregroundStyle(row.indented ? AppColors.inkSecondary : .primary)
                            .padding(.leading, row.indented ? 12 : 0)
                        Spacer(minLength: 8)
                        Text(row.value).font(.subheadline).monospacedDigit()
                    }
                    .padding(.vertical, 6)
                    .accessibilityElement(children: .combine)
                    if row.id != rows.last?.id { Divider() }
                }
            }
            .padding(.horizontal, 12)
            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 14))
        }
    }

    private func block(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.subheadline.weight(.semibold))
            Text(text).font(.subheadline).fixedSize(horizontal: false, vertical: true)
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
