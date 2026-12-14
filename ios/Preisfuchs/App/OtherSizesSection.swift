import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Andere Größen“ auf der Produktseite: dasselbe Produkt (`family_key`) in anderen Packungen, nach Grundpreis;
/// Größen ohne Preis fehlen vorerst (`ProductFamilies.otherSizes`). Antippen öffnet die Größe. Bei Fehlern bleibt
/// der Abschnitt weg.
struct OtherSizesSection: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Abstand nach oben, nur wenn der Abschnitt etwas zeigt (leer nimmt er keinen Platz ein).
    var topSpacing: CGFloat = 0
    @State private var sizes: [ProductFamilies.SizeOption] = []
    @State private var openingID: String?
    @State private var opened: GroceryProduct?

    /// Nur mit echtem Katalog (wie die Katalogsuche); in der Demo gibt es keine Familien.
    private var service: ArticleSearchService? {
        guard model.canBrowseCatalog, let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else { return nil }
        return ArticleSearchService(config: config)
    }

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, sizes.isEmpty ? 0 : topSpacing)
            .task(id: product.id) { await load() }
            .sheet(item: $opened) { size in
                ProductDetailSheet(model: model, product: size)
                    .presentationDetents([.large])
                    .presentationDragIndicator(.visible)
            }
    }

    @ViewBuilder
    private var content: some View {
        if sizes.isEmpty {
            // Unsichtbarer Platzhalter, damit `.task` auch ohne Inhalt läuft.
            Color.clear.frame(height: 0).accessibilityHidden(true)
        } else {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Kicker("Andere Größen")
                    .padding(.horizontal, Metrics.Space.one)
                VStack(spacing: 0) {
                    ForEach(sizes) { size in
                        if size.id != sizes.first?.id {
                            ProductRowDivider(leading: 0)
                        }
                        Button { open(size) } label: { row(size) }
                            .buttonStyle(.plain)
                            .disabled(openingID != nil)
                            .accessibilityLabel(accessibilityText(size))
                            .accessibilityHint("Öffnet diese Größe.")
                            .accessibilityIdentifier("product.otherSize.\(size.articleID)")
                    }
                }
                .padding(.horizontal, Metrics.Inset.row)
                .productPageCard(radius: Metrics.Radius.large)
            }
        }
    }

    private func row(_ size: ProductFamilies.SizeOption) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(size.size)
                    .korbloText(15, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                if let unitPrice = size.unitPrice, let unit = size.unit {
                    Text("\(PriceFormatting.euro(unitPrice)) / \(unit)")
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                        .monospacedDigit()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 2) {
                if let price = size.price {
                    Text(PriceFormatting.euro(price))
                        .korbloText(15, .heavy, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.accent)
                        .monospacedDigit()
                    // Am Preis nur das Datum, klein rechts.
                    if let date = size.observedAt { ObservedDate(date: date) }
                } else {
                    Text(UnpricedCatalog.noPriceLabel)
                        .korbloText(12, .semibold, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            if openingID == size.id {
                ProgressView().tint(AppColors.accent)
            } else {
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(AppColors.chevron)
            }
        }
        .multilineTextAlignment(.leading)
        .padding(.vertical, 10)
        .frame(minHeight: 52)
        .contentShape(Rectangle())
    }

    private func isStale(_ date: Date) -> Bool {
        Date.now.timeIntervalSince(date) > Double(PricingRules.staleAfterDays) * 24 * 60 * 60
    }

    private func accessibilityText(_ size: ProductFamilies.SizeOption) -> String {
        var parts = [size.size]
        if let price = size.price {
            parts.append(PriceFormatting.euro(price))
            if let unitPrice = size.unitPrice, let unit = size.unit {
                parts.append("\(PriceFormatting.euro(unitPrice)) pro \(unit)")
            }
            if let date = size.observedAt {
                parts.append("Stand " + PriceFormatting.date(date) + (isStale(date) ? ", möglicherweise veraltet" : ""))
            }
        } else {
            parts.append(UnpricedCatalog.noPriceLabel)
        }
        return parts.joined(separator: ", ")
    }

    @MainActor
    private func load() async {
        guard let service, let articleID = UUID(uuidString: product.id) else {
            sizes = []
            return
        }
        sizes = (try? await service.otherSizes(of: articleID)) ?? []
    }

    @MainActor
    private func open(_ size: ProductFamilies.SizeOption) {
        guard openingID == nil, let service, let articleID = UUID(uuidString: size.articleID) else { return }
        openingID = size.id
        Task {
            if let entry = try? await service.entry(articleID: articleID) {
                opened = try? await model.loadSearchProduct(for: entry)
            }
            openingID = nil
        }
    }
}
