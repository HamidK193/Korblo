import PreisfuchsDomain
import SwiftUI

/// Angebote: „Neueste zuerst“ (Standard) oder „Höchster Rabatt“; Kategorie-Chips grenzen ein
/// und zeigen nur Kategorien mit Angeboten (wie `mobile/src/app/(tabs)/angebote.tsx`).
struct OffersScreen: View {
    let model: PriceListModel
    @State private var sort = OfferSort.newest
    @State private var category: String?

    private var allOffers: [GroceryProduct] { sort.sorted(model.offerProducts) }

    /// Kategorien mit Angeboten in Markt-Reihenfolge, mit Anzahl.
    private func chips(for offers: [GroceryProduct]) -> [(name: String, count: Int)] {
        let counts = Dictionary(grouping: offers, by: \.category).mapValues(\.count)
        let ordered = model.categories.filter { counts[$0] != nil }
        let rest = counts.keys.filter { !ordered.contains($0) }.sorted()
        return (ordered + rest).map { (name: $0, count: counts[$0] ?? 0) }
    }

    var body: some View {
        let offers = allOffers
        let categoryChips = chips(for: offers)
        let active = categoryChips.contains { $0.name == category } ? category : nil
        let shown = active.map { name in offers.filter { $0.category == name } } ?? offers

        ScrollView {
            VStack(spacing: 16) {
                CatalogFeedback(model: model)
                if offers.isEmpty && !model.isLoading && model.errorMessage == nil {
                    CatalogEmptyView(title: "Keine Angebote beobachtet", message: "Sobald die Quellen Angebote melden, findest du sie hier.", symbol: "tag", actionTitle: "Erneut laden") {
                        Task { await model.reload() }
                    }
                } else {
                    chipRow {
                        ForEach(OfferSort.allCases, id: \.self) { option in
                            chip(option.rawValue, selected: sort == option) { sort = option }
                        }
                    }
                    if categoryChips.count > 1 {
                        chipRow {
                            chip("Alle Kategorien", selected: active == nil) { category = nil }
                            ForEach(categoryChips, id: \.name) { entry in
                                chip("\(entry.name) · \(entry.count)", selected: active == entry.name) {
                                    category = active == entry.name ? nil : entry.name
                                }
                                .accessibilityLabel("\(entry.name), \(entry.count) Angebote")
                            }
                        }
                    }
                    ProductCards(model: model, products: shown)
                    Text("Preise sind Beobachtungen zum angegebenen Stand. Aktionen können inzwischen beendet sein.")
                        .font(.caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding()
        }
        .korbloScreen()
        .navigationTitle("Angebote")
        .refreshable { await model.reload() }
    }

    private func chipRow<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) { content() }
                .padding(.horizontal, 16)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -16)
    }

    private func chip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.footnote.weight(.bold))
                .foregroundStyle(selected ? AppColors.paper : AppColors.ink)
                .padding(.horizontal, 14)
                .frame(minHeight: 36)
                .background(selected ? AppColors.ink : AppColors.card, in: Capsule())
                .overlay { Capsule().strokeBorder(selected ? AppColors.ink : AppColors.border, lineWidth: 1) }
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
