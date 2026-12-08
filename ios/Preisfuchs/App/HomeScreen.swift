import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct HomeScreen: View {
    @Bindable var model: PriceListModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                SearchField(text: $model.searchText)
                    .submitLabel(.search)
                    .onSubmit { model.selectedTab = .search }
                CatalogFeedback(model: model)

                if model.origin == .demo && ProcessInfo.processInfo.arguments.contains("--preview-ad-slot") {
                    AdSlot()
                }

                if !model.categories.isEmpty {
                    CategoryStrip(model: model)
                }

                if !model.basicSummaries.isEmpty {
                    BasicsStrip(model: model)
                }

                if !model.products.isEmpty {
                    HomeOffersSection(model: model)
                    let observedProducts = model.lowestObservedProducts
                    if !observedProducts.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Beobachtete Preise")
                                .font(.title2.bold())
                                .accessibilityAddTraits(.isHeader)
                            ProductCards(model: model, products: observedProducts)
                        }
                    }
                } else if !model.isLoading && model.errorMessage == nil {
                    CatalogEmptyView(title: "Noch keine Beobachtungen", message: "Lade die verfügbaren Produktbeobachtungen erneut.", actionTitle: "Erneut laden") {
                        Task { await model.reload() }
                    }
                }
            }
            .padding()
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(AppColors.ink)
        .background(AppColors.paper)
        .navigationTitle("Korblo")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                // Wortmarke aus docs/brand (Fredoka Bold als Pfad, roter Ring).
                Image("Wordmark")
                    .resizable()
                    .scaledToFit()
                    .frame(height: 26)
                    .accessibilityLabel("Korblo")
                    .accessibilityAddTraits(.isHeader)
            }
            ToolbarItem(placement: .topBarTrailing) {
                LocationButton()
            }
        }
        .refreshable {
            await model.reload()
            await model.loadBasicSummaries()
        }
    }
}

private struct CategoryStrip: View {
    let model: PriceListModel

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Kategorien")
                .font(.headline)
                .accessibilityAddTraits(.isHeader)
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(model.categories, id: \.self) { category in
                        Button { model.search(category: category) } label: {
                            Label(category, systemImage: CategorySymbol.name(for: category))
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .frame(minHeight: 44)
                                .background(AppColors.soft, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Kategorie \(category) suchen")
                    }
                }
            }
            .scrollIndicators(.hidden)
        }
        .accessibilityIdentifier("home.categories")
    }
}

/// Produkttypen („Basics“): günstigster beobachteter Vergleichspreis je Typ.
/// Die Views haben keinen Ortsfilter (Preise aus ganz Deutschland); Texte nennen keinen Ortsbezug.
private struct BasicsStrip: View {
    let model: PriceListModel
    @State private var selected: BasicSummary?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Basics im Preisvergleich")
                .font(.title2.bold())
                .accessibilityAddTraits(.isHeader)
            Text("Günstigster beobachteter Preis, umgerechnet auf dieselbe Menge.")
                .font(.caption)
                .foregroundStyle(.secondary)
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 10) {
                    ForEach(model.basicSummaries) { summary in
                        BasicCard(summary: summary) { selected = summary }
                    }
                }
                .padding(.vertical, 2)
            }
            .scrollIndicators(.hidden)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home.basics")
        .sheet(item: $selected) { summary in
            BasicTypeSheet(model: model, summary: summary)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }
}

private struct BasicCard: View {
    let summary: BasicSummary
    let open: () -> Void
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var marketText: String {
        summary.retailerCount == 1 ? "1 Markt" : "\(summary.retailerCount) Märkte"
    }

    private var accessibilityText: String {
        var parts = [summary.basicName]
        if let price = summary.minComparablePrice {
            parts.append("ab \(PriceFormatting.euro(price)) \(summary.referenceLabel)")
        }
        parts.append(marketText)
        if let date = summary.newestObservedAt {
            parts.append("Stand \(PriceFormatting.date(date))")
        }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Button(action: open) {
            VStack(alignment: .leading, spacing: 4) {
                Text(summary.basicName)
                    .font(.subheadline.weight(.semibold))
                    .multilineTextAlignment(.leading)
                    .lineLimit(dynamicTypeSize.isAccessibilitySize ? nil : 2)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 4)
                if let price = summary.minComparablePrice {
                    Text("ab \(PriceFormatting.euro(price))")
                        .font(.title3.bold().monospacedDigit())
                        .foregroundStyle(AppColors.savings)
                }
                Text(summary.referenceLabel)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Text(marketText)
                    .font(.caption.weight(.semibold))
                if let date = summary.newestObservedAt {
                    Text("Stand: \(PriceFormatting.date(date))")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: dynamicTypeSize.isAccessibilitySize ? 240 : 150, alignment: .leading)
            .frame(minHeight: 130, alignment: .topLeading)
            .padding(12)
            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 16))
            .overlay {
                RoundedRectangle(cornerRadius: 16)
                    .strokeBorder(AppColors.border, lineWidth: 1)
                    .allowsHitTesting(false)
            }
            .contentShape(RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(accessibilityText)
        .accessibilityHint("Zeigt das günstigste Angebot je Markt")
        .accessibilityIdentifier("home.basic.\(summary.id)")
    }
}

private struct HomeOffersSection: View {
    let model: PriceListModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("Beobachtete Angebote")
                    .font(.title2.bold())
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Button("Alle") { model.selectedTab = .offers }
                    .font(.subheadline.weight(.semibold))
                    .frame(minWidth: 44, minHeight: 44)
                    .foregroundStyle(AppColors.accent)
                    .accessibilityLabel("Alle beobachteten Angebote")
            }
            if model.offerProducts.isEmpty {
                Text("Die Quellen melden derzeit keine vergleichbaren Angebote.")
                    .font(.subheadline).foregroundStyle(.secondary)
            } else {
                ProductCards(model: model, products: Array(model.offerProducts.prefix(2)))
            }
        }
        .accessibilityIdentifier("home.offers")
    }
}

#Preview("Start · Demo") {
    let model = PriceListModel(environment: .demo)
    NavigationStack { HomeScreen(model: model) }
        .task { await model.loadIfNeeded() }
}
