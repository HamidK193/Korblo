import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct SearchScreen: View {
    @Bindable var model: PriceListModel
    @State private var showsFilters = false
    @State private var selectedSearchHit: ArticleSearchHit?

    private var groups: [(category: String, products: [GroceryProduct])] {
        Dictionary(grouping: model.filteredProducts, by: \.category)
            .sorted { $0.key.localizedStandardCompare($1.key) == .orderedAscending }
            .map { (category: $0.key, products: $0.value) }
    }

    var body: some View {
        List {
            CatalogFeedback(model: model)
                .listRowBackground(Color.clear)
            if model.searchText.isEmpty && !model.searchHistory.isEmpty {
                Section("Zuletzt gesucht") {
                    ForEach(model.searchHistory, id: \.self) { query in
                        Button { model.searchText = query } label: {
                            Label(query, systemImage: "clock")
                        }
                    }
                    Button("Verlauf löschen") { model.clearSearchHistory() }
                }
            }
            if model.filteredProducts.isEmpty && model.additionalSearchHits.isEmpty && !model.isLoading && model.errorMessage == nil {
                CatalogEmptyView(
                    title: model.products.isEmpty ? "Noch keine Beobachtungen" : "Keine Treffer",
                    message: model.products.isEmpty ? "Lade die verfügbaren Beobachtungen erneut." : "Versuche einen anderen Suchbegriff oder entferne die Filter.",
                    symbol: "magnifyingglass",
                    actionTitle: model.products.isEmpty ? "Erneut laden" : "Suche zurücksetzen"
                ) {
                    if model.products.isEmpty { Task { await model.reload() } }
                    else {
                        model.searchText = ""
                        model.filters = CatalogFilters()
                    }
                }
                .listRowBackground(Color.clear)
            } else {
                if model.filters.sort != .name {
                    ForEach(model.filteredProducts) { ProductListRow(model: model, product: $0) }
                } else {
                    ForEach(groups, id: \.category) { group in
                        Section(group.category) {
                            ForEach(group.products) { product in
                                ProductListRow(model: model, product: product)
                            }
                        }
                    }
                }
            }
            if !model.additionalSearchHits.isEmpty {
                Section {
                    ForEach(model.additionalSearchHits) { hit in
                        Button { selectedSearchHit = hit } label: {
                            ArticleSearchSummary(hit: hit)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("search.article.\(hit.articleId.uuidString)")
                    }
                } header: {
                    Text("Weitere Katalogtreffer · deutschlandweit")
                } footer: {
                    Text("Preisbeobachtungen können je Filiale abweichen. Quelle und mögliche Rabattbedingungen stehen in den Details.")
                    if model.filters.sort == .unitPrice {
                        Text("Weitere Katalogtreffer sind nach Relevanz sortiert. Grundpreise stehen erst in den Details.")
                    }
                }
            }
        }
        .navigationTitle("Produkte suchen")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showsFilters = true } label: { Label("Filter", systemImage: "line.3.horizontal.decrease.circle") }
            }
        }
        .sheet(isPresented: $showsFilters) { FilterSheet(model: model) }
        .sheet(item: $selectedSearchHit) { hit in
            ArticleSearchDetail(model: model, hit: hit)
        }
        .searchable(text: $model.searchText, placement: .navigationBarDrawer(displayMode: .always), prompt: "Lebensmittel suchen")
        .searchSuggestions {
            ForEach(model.searchSuggestions) { product in
                Button {
                    model.searchText = product.name
                    model.rememberSearch()
                    model.selectedProduct = product
                } label: {
                    HStack {
                        ProductImage(url: product.imageURL, category: product.category, size: 32)
                        Text(product.name)
                    }
                }
                .accessibilityIdentifier("search.suggestion.\(product.id)")
            }
        }
        .onSubmit(of: .search) { model.rememberSearch() }
        .refreshable { await model.reload() }
    }
}

private struct ArticleSearchSummary: View {
    let hit: ArticleSearchHit

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(hit.name).font(.subheadline.weight(.semibold))
            if let brand = hit.brandName, !brand.isEmpty {
                Text(brand).font(.caption).foregroundStyle(.secondary)
            }
            // A price without a timestamp must not be presented as current.
            if let price = hit.bestPrice, let observedAt = hit.bestPriceObservedAt {
                Text("ab \(PriceFormatting.euro(price)) · deutschlandweit").font(.subheadline)
                Text("Stand: \(PriceFormatting.date(observedAt))").font(.caption)
                Text("Quelle und Rabattbedingungen: Details öffnen")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                Text("Noch kein datierter Preis beobachtet").font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .padding(.vertical, 5)
    }
}

private struct ArticleSearchDetail: View {
    let model: PriceListModel
    let hit: ArticleSearchHit
    @Environment(\.dismiss) private var dismiss
    @State private var product: GroceryProduct?
    @State private var isLoading = true
    @State private var couldNotLoad = false
    @State private var attempt = 0

    var body: some View {
        Group {
            if let product {
                ProductDetailSheet(model: model, product: product)
            } else {
                NavigationStack {
                    List {
                        ArticleSearchSummary(hit: hit)
                        if isLoading {
                            ProgressView("Preisquellen werden geladen …")
                        } else {
                            Text(couldNotLoad
                                 ? "Preisdetails sind gerade nicht verfügbar. Bitte versuche es erneut."
                                 : "Für diesen Artikel sind derzeit keine Preisdetails verfügbar.")
                            Button("Erneut versuchen") { attempt += 1 }
                        }
                        Text("Die Katalogsuche nennt keine ursprüngliche Preisquelle oder Rabattbedingungen. Maßgeblich sind die einzelnen Preisbeobachtungen.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    .navigationTitle("Katalogartikel")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Schließen") { dismiss() }
                        }
                    }
                }
            }
        }
        .task(id: attempt) {
            isLoading = true
            couldNotLoad = false
            do {
                let loaded = try await model.loadSearchProduct(for: hit)
                try Task.checkCancellation()
                product = loaded
            } catch is CancellationError {
                return
            } catch {
                guard !Task.isCancelled else { return }
                couldNotLoad = true
            }
            isLoading = false
        }
    }
}
