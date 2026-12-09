import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Andere Größen“ im Produktblatt: dasselbe Produkt (`family_key`) in anderen Packungen, nach Grundpreis;
/// Größen ohne Preis zuletzt mit „Noch kein Preis“. Antippen öffnet die Größe. Bei Fehlern bleibt der Abschnitt weg.
struct OtherSizesSection: View {
    let model: PriceListModel
    let product: GroceryProduct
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
            .task(id: product.id) { await load() }
            .sheet(item: $opened) { size in
                ProductDetailSheet(model: model, product: size)
            }
    }

    @ViewBuilder
    private var content: some View {
        if sizes.isEmpty {
            // Unsichtbarer Platzhalter, damit `.task` auch ohne Inhalt läuft.
            Color.clear.frame(height: 0).accessibilityHidden(true)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                Text("Andere Größen")
                    .font(.title3.bold())
                    .accessibilityAddTraits(.isHeader)
                VStack(spacing: 0) {
                    ForEach(sizes) { size in
                        Button { open(size) } label: { row(size) }
                            .buttonStyle(.plain)
                            .disabled(openingID != nil)
                            .accessibilityLabel(accessibilityText(size))
                            .accessibilityHint("Öffnet diese Größe.")
                            .accessibilityIdentifier("product.otherSize.\(size.articleID)")
                        if size.id != sizes.last?.id { Divider() }
                    }
                }
                .padding(.horizontal, 12)
                .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 14))
            }
        }
    }

    private func row(_ size: ProductFamilies.SizeOption) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(size.size).font(.subheadline.weight(.semibold))
                if let unitPrice = size.unitPrice, let unit = size.unit {
                    Text("\(PriceFormatting.euro(unitPrice)) / \(unit)")
                        .font(.caption).foregroundStyle(AppColors.inkSecondary).monospacedDigit()
                }
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 2) {
                if let price = size.price {
                    Text(PriceFormatting.euro(price)).font(.subheadline.weight(.semibold)).monospacedDigit()
                    if let date = size.observedAt {
                        Text(PriceFormatting.shortDate(date))
                            .font(.caption2.monospacedDigit())
                            .foregroundStyle(isStale(date) ? AppColors.warning : AppColors.inkSecondary)
                    }
                } else {
                    Text(UnpricedCatalog.noPriceLabel)
                        .font(.caption.weight(.semibold)).foregroundStyle(AppColors.inkSecondary)
                }
            }
            if openingID == size.id {
                ProgressView()
            } else {
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(AppColors.inkSecondary)
            }
        }
        .frame(minHeight: 44)
        .padding(.vertical, 8)
        .contentShape(.rect)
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
