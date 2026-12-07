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
        .refreshable { await model.reload() }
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
