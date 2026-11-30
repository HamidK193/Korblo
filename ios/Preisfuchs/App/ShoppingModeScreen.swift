import PreisfuchsDomain
import SwiftUI
import UIKit

struct ShoppingModeScreen: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @State private var marketID = ""
    @State private var previousIdleTimerDisabled = false
    @State private var ownsIdleTimer = false

    private var products: [GroceryProduct] { model.shoppingProducts }
    private var comparison: BasketComparison {
        BasketComparison.calculate(products: products, quantities: model.shoppingProgress.quantities)
    }

    private func observation(for product: GroceryProduct) -> PriceObservation? {
        let prices = product.comparisonPrices()
        return marketID.isEmpty ? prices.first : prices.first { $0.normalizedRetailer == marketID }
    }

    private func group(for product: GroceryProduct) -> String {
        observation(for: product)?.normalizedRetailer ?? "Ohne Marktpreis"
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ShoppingProgressHeader(products: products, progress: model.shoppingProgress)
                    Picker("Einkaufen bei", selection: $marketID) {
                        Text("Je Artikel günstigster Markt").tag("")
                        ForEach(comparison.markets) { market in Text(market.retailer).tag(market.id) }
                    }
                    Text("\(products.filter { observation(for: $0) != nil }.count) von \(products.count) Artikeln mit Preis")
                        .font(.footnote)
                    Text("Nach Markt und Kategorie sortiert. Gangdaten liegen nicht vor. Der Bildschirm bleibt im Einkaufsmodus an.")
                        .font(.caption).foregroundStyle(.secondary)
                    Button("Alle Haken zurücksetzen") { model.shoppingProgress.resetChecks() }
                }
                ForEach(Set(products.map { group(for: $0) }).sorted(), id: \.self) { groupID in
                    let grouped = products.filter { group(for: $0) == groupID }
                    let title = grouped.first.flatMap { observation(for: $0)?.retailer } ?? "Ohne Marktpreis"
                    ForEach(Set(grouped.map(\.category)).sorted(), id: \.self) { category in
                        Section("\(title) · \(category)") {
                            ForEach(grouped.filter { $0.category == category }) { product in
                                ShoppingItemRow(product: product, observation: observation(for: product),
                                                progress: model.shoppingProgress, large: true)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Einkaufsmodus")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
        .onAppear {
            previousIdleTimerDisabled = UIApplication.shared.isIdleTimerDisabled
            ownsIdleTimer = true
            updateIdleTimer()
        }
        .onChange(of: scenePhase) { updateIdleTimer() }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = previousIdleTimerDisabled
            ownsIdleTimer = false
        }
        .onChange(of: comparison.markets.map(\.id)) {
            if !marketID.isEmpty && !comparison.markets.contains(where: { $0.id == marketID }) { marketID = "" }
        }
    }

    private func updateIdleTimer() {
        guard ownsIdleTimer else { return }
        UIApplication.shared.isIdleTimerDisabled = scenePhase == .active ? true : previousIdleTimerDisabled
    }
}
