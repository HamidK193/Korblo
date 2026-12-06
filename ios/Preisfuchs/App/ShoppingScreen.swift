import PreisfuchsDomain
import SwiftUI

struct ShoppingScreen: View {
    let model: PriceListModel
    @State private var showingShoppingMode = false

    private var products: [GroceryProduct] { model.shoppingProducts }
    private var categories: [String] { Set(products.map(\.category)).sorted() }
    private var comparison: BasketComparison {
        BasketComparison.calculate(products: products, quantities: model.shoppingProgress.quantities)
    }

    var body: some View {
        Group {
            if products.isEmpty {
                CatalogEmptyView(title: "Deine Liste ist noch leer", message: "Füge Produkte über das Plus in der Preisübersicht hinzu.", actionTitle: "Produkte suchen") {
                    model.selectedTab = .search
                }
            } else {
                List {
                    Section {
                        VStack(alignment: .leading, spacing: 12) {
                            ShoppingProgressHeader(products: products, progress: model.shoppingProgress)
                            Button {
                                showingShoppingMode = true
                            } label: {
                                Label("Einkaufsmodus starten", systemImage: "cart")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(maxWidth: .infinity, minHeight: 44)
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(AppColors.action)
                        }
                        .padding(.vertical, 6)
                        .listRowBackground(AppColors.soft)
                    }
                    BasketSummary(comparison: comparison, productCount: products.count)
                    ForEach(categories, id: \.self) { category in
                        Section(category) {
                            ForEach(products.filter { $0.category == category }) { product in
                                // The list opens products; ticking off happens in shopping mode.
                                VStack(alignment: .leading, spacing: 4) {
                                    ProductListRow(model: model, product: product, showListAction: true)
                                    Stepper("\(model.shoppingProgress.quantity(for: product.id)) Packungen", value: Binding(
                                        get: { model.shoppingProgress.quantity(for: product.id) },
                                        set: { model.shoppingProgress.setQuantity($0, for: product.id) }
                                    ), in: 1...99)
                                        .font(.subheadline)
                                }
                                .listRowBackground(AppColors.paper)
                                .listRowSeparatorTint(AppColors.border)
                            }
                        }
                    }
                }
                .listStyle(.insetGrouped)
            }
        }
        .sheet(isPresented: $showingShoppingMode) { ShoppingModeScreen(model: model) }
    }
}

struct ShoppingProgressHeader: View {
    let products: [GroceryProduct]
    let progress: ShoppingProgressStore
    private var completed: Int { products.filter { progress.isChecked($0.id) }.count }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(completed) von \(products.count) Artikeln abgehakt")
                .font(.subheadline.weight(.semibold))
            ProgressView(value: Double(completed), total: Double(max(1, products.count)))
                .tint(AppColors.accent)
            if !products.isEmpty && completed == products.count {
                Text("Einkauf abgeschlossen. Alle Artikel sind abgehakt.").font(.headline)
            }
            if let message = progress.message { Text(message).font(.footnote).foregroundStyle(.red) }
        }
    }
}

struct ShoppingItemRow: View {
    let product: GroceryProduct
    let observation: PriceObservation?
    let progress: ShoppingProgressStore
    let large: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                progress.toggle(product.id)
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: progress.isChecked(product.id) ? "checkmark.circle.fill" : "circle")
                        .font(large ? .largeTitle : .title2)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(product.name).font(large ? .title3.weight(.semibold) : .headline)
                            .strikethrough(progress.isChecked(product.id))
                        Text(product.packageSize).font(.caption)
                    }
                    Spacer(minLength: 0)
                }
                .frame(minHeight: large ? 64 : 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(product.name), \(progress.isChecked(product.id) ? "abgehakt" : "offen")")
            .accessibilityHint("Doppeltippen ändert den Abhakstatus")
            Stepper("\(progress.quantity(for: product.id)) Packungen", value: Binding(
                get: { progress.quantity(for: product.id) },
                set: { progress.setQuantity($0, for: product.id) }
            ), in: 1...99)
                .font(.subheadline)
            if let observation {
                Text("\(PriceFormatting.euro(observation.price * Decimal(progress.quantity(for: product.id)))) · \(observation.retailer)")
                    .font(.headline)
                Text("\(PriceFormatting.euro(observation.price)) je Packung").font(.caption)
                PriceProvenance(price: observation)
            } else {
                Text("Kein Preis vorhanden").font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, large ? 8 : 4)
    }
}
