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
                    let observedProducts = model.recentlyObservedProducts
                    if !observedProducts.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Gerade beobachtet")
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
            // Textfarbe nur für den Inhalt: Die Leiste (Standort) und ihre Sheets behalten die Tönung.
            .foregroundStyle(AppColors.ink)
        }
        .korbloScreen()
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
                LocationButton(compact: true)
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
/// Ein Tipp öffnet den Typ wie jedes andere Produkt (Bild, Preise je Markt, „Auf die Liste“).
@MainActor
private struct BasicsStrip: View {
    let model: PriceListModel
    @State private var loadingType: String?
    @State private var loadFailed = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Basics im Preisvergleich")
                .font(.title2.bold())
                .accessibilityAddTraits(.isHeader)
            Text("Günstigster beobachteter Preis, umgerechnet auf dieselbe Menge.")
                .font(.caption)
                .foregroundStyle(AppColors.inkSecondary)
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 10) {
                    ForEach(model.basicSummaries) { summary in
                        if let figures = model.basicCardFigures(summary) {
                            BasicCard(summary: summary, figures: figures, isLoading: loadingType == summary.id) { openBasic(summary) }
                        }
                    }
                }
                .padding(.vertical, 2)
            }
            .scrollIndicators(.hidden)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home.basics")
        .alert("Produkt nicht geladen", isPresented: $loadFailed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Das Produkt konnte gerade nicht geladen werden. Bitte versuche es erneut.")
        }
    }

    private func openBasic(_ summary: BasicSummary) {
        guard loadingType == nil else { return }
        loadingType = summary.id
        Task {
            do {
                model.selectedProduct = try await model.loadBasicProduct(summary)
            } catch is CancellationError {
                // Abgebrochen: nichts anzeigen.
            } catch {
                loadFailed = true
            }
            loadingType = nil
        }
    }
}

/// Preis, Marktzahl und Datum stammen aus denselben Angeboten wie im Produkt-Blatt (`figures`).
private struct BasicCard: View {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    let isLoading: Bool
    let open: () -> Void
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var marketText: String {
        figures.marketCount == 1 ? "1 Markt" : "\(figures.marketCount) Märkte"
    }

    private var accessibilityText: String {
        var parts = [summary.basicName]
        if BasicImageCatalog.shared.url(for: summary.basicType, thumbnail: true) != nil {
            parts.append(BasicImageCatalog.accessibilityLabel)
        }
        parts.append("ab \(PriceFormatting.euro(figures.price)) \(summary.referenceLabel)")
        parts.append(marketText)
        if let date = figures.observedAt {
            parts.append("Stand \(PriceFormatting.date(date))")
        }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Button(action: open) {
            VStack(alignment: .leading, spacing: 4) {
                ProductImage(url: BasicProduct.imageURL(for: summary.basicType),
                             category: BasicProduct.category(for: summary.basicType), size: 56)
                    .overlay {
                        if isLoading {
                            ProgressView()
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                                .background(AppColors.soft.opacity(0.7), in: RoundedRectangle(cornerRadius: 12))
                        }
                    }
                Text(summary.basicName)
                    .font(.subheadline.weight(.semibold))
                    .multilineTextAlignment(.leading)
                    .lineLimit(dynamicTypeSize.isAccessibilitySize ? nil : 2)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 4)
                Text("ab \(PriceFormatting.euro(figures.price))")
                    .font(.title3.bold().monospacedDigit())
                    .foregroundStyle(AppColors.savings)
                Text(summary.referenceLabel)
                    .font(.caption)
                    .foregroundStyle(AppColors.inkSecondary)
                Text(marketText)
                    .font(.caption.weight(.semibold))
                if let date = figures.observedAt {
                    Text(PriceFormatting.shortDate(date))
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
            .frame(width: dynamicTypeSize.isAccessibilitySize ? 240 : 150, alignment: .leading)
            .frame(minHeight: 190, alignment: .topLeading)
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
        .disabled(isLoading)
        .accessibilityLabel(accessibilityText)
        .accessibilityValue(isLoading ? "Wird geladen" : "")
        .accessibilityHint("Öffnet das Produkt mit den Preisen je Markt")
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
                    .font(.subheadline).foregroundStyle(AppColors.inkSecondary)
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
