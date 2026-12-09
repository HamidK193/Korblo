import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Liste nach docs/LISTE_PLAN.md: eine Antwort oben, ein leiser Tipp, schlanke Zeilen darunter.
/// Liste, Marktvergleich und Einkaufsmodus lesen denselben Einkaufsplan (`model.listPlan`).
struct ShoppingScreen: View {
    let model: PriceListModel
    @State private var showingShoppingMode = false
    @State private var showingComparison = false
    @State private var editing: GroceryProduct?

    var body: some View {
        Group {
            if let plan = model.listPlan {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        header(count: plan.items.count)
                        if model.isLoading && model.products.isEmpty {
                            HStack(spacing: 10) {
                                ProgressView()
                                Text("Preise werden geladen …").font(.headline)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(16)
                            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 20))
                        } else {
                            ListAnswerCard(plan: plan) {
                                showingShoppingMode = true
                            } compare: {
                                showingComparison = true
                            } resetChoice: {
                                model.shoppingProgress.setPlanChoice(.auto)
                            }
                            if let tip = plan.splitTip {
                                SplitTipRow(plan: plan, tip: tip) { model.shoppingProgress.setPlanChoice(.split) }
                            }
                        }
                        if let message = model.shoppingProgress.message {
                            Text(message).font(.footnote).foregroundStyle(AppColors.accent)
                        }
                        Text("DEINE ARTIKEL")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(AppColors.inkSecondary)
                            .padding(.top, 8)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(plan.items) { item in
                            ListItemRow(item: item, plan: plan, progress: model.shoppingProgress) {
                                editing = item.product
                            }
                        }
                        Button {
                            model.selectedTab = .search
                        } label: {
                            Label("Artikel hinzufügen", systemImage: "plus")
                                .font(.subheadline.weight(.bold))
                                .foregroundStyle(AppColors.accent)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                .padding(.horizontal, 12)
                                .overlay {
                                    RoundedRectangle(cornerRadius: 14)
                                        .strokeBorder(AppColors.border, style: StrokeStyle(lineWidth: 1.5, dash: [5]))
                                }
                        }
                        .buttonStyle(.plain)
                        Text((model.origin == .demo ? "Einige Preise sind Beispielpreise zum Testen. " : "")
                             + "Summen sind Schätzungen aus Preisbeobachtungen mit dem angegebenen Datum. Im Markt kann der Preis abweichen.")
                            .font(.caption2)
                            .foregroundStyle(AppColors.inkSecondary)
                            .padding(.top, 4)
                    }
                    .padding(16)
                }
            } else {
                CatalogEmptyView(title: "Deine Liste ist noch leer", message: "Füge Produkte über das Plus in der Preisübersicht hinzu.", actionTitle: "Produkte suchen") {
                    model.selectedTab = .search
                }
            }
        }
        // Ganzer Bildschirm: Im Markt soll ein Wischen den Einkaufsmodus nicht schließen („Fertig“ schließt).
        .fullScreenCover(isPresented: $showingShoppingMode) { ShoppingModeScreen(model: model) }
        .sheet(isPresented: $showingComparison) {
            MarketComparisonSheet(model: model)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(item: $editing) { product in
            ListItemSheet(model: model, product: product)
                // Bei großer Schrift ganz aufziehbar, damit „Von der Liste entfernen“ erreichbar bleibt.
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    // „4 Artikel“ zählt Zeilen, nicht Packungen; kein Datum im Kopf.
    private func header(count: Int) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Meine Liste").font(.title2.bold()).accessibilityAddTraits(.isHeader)
            Text(count == 1 ? "1 Artikel" : "\(count) Artikel")
                .font(.subheadline)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }
}

/// Eine Zeile der Liste: links abhaken, Tippen öffnet Menge, Preise und Entfernen.
/// Darunter der Markt, rechts die Zeilensumme und klein das Datum der Beobachtung.
struct ListItemRow: View {
    let item: ListPlan.Item
    let plan: ListPlan
    let progress: ShoppingProgressStore
    let open: () -> Void

    private var detail: String {
        if let observation = item.observation {
            let store = plan.name(of: observation.normalizedRetailer)
            return item.quantity > 1 ? "\(store) · je \(PriceFormatting.euro(observation.price))" : store
        }
        if let elsewhere = item.elsewhere {
            let here = plan.mode == .store ? plan.storeIDs.first.map { "Bei \(plan.name(of: $0)) kein Preis" } : nil
            return "\(here ?? "Kein Preis") · \(plan.name(of: elsewhere.normalizedRetailer)) \(PriceFormatting.euro(elsewhere.price))"
        }
        return "Noch keine Preisbeobachtung"
    }

    var body: some View {
        let product = item.product
        let checked = progress.isChecked(product.id)
        let dated = item.observation ?? item.elsewhere
        HStack(spacing: 4) {
            Button {
                progress.toggle(product.id)
            } label: {
                Image(systemName: checked ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(checked ? AppColors.savings : AppColors.inkSecondary)
                    .frame(width: 44, height: 44)
                    .contentShape(.rect)
            }
            .accessibilityLabel("\(product.name) abhaken")
            .accessibilityValue(checked ? "abgehakt" : "offen")

            Button(action: open) {
                HStack(spacing: 10) {
                    ProductImage(url: product.imageURL, category: product.category, size: 44)
                        .opacity(checked ? 0.55 : 1)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(item.quantity) × \(product.name) · \(product.packageSize)")
                            .font(.subheadline.weight(.semibold))
                            .strikethrough(checked)
                            .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                            .lineLimit(2)
                        Text(detail)
                            .font(.caption.weight(item.observation == nil ? .semibold : .regular))
                            .foregroundStyle(item.observation == nil ? AppColors.accent : AppColors.inkSecondary)
                            .lineLimit(2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(item.lineTotal.map { PriceFormatting.euro($0) } ?? "–")
                            .font(.headline.monospacedDigit())
                            .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                        if let dated {
                            ObservedDate(observation: dated)
                        }
                    }
                    .fixedSize()
                }
                .frame(minHeight: 56)
                .contentShape(.rect)
            }
            .accessibilityIdentifier("product.open.\(product.id)")
            .accessibilityHint("Menge ändern, Preise ansehen oder entfernen")
        }
        .buttonStyle(.plain)
        .padding(.vertical, 4)
        .padding(.leading, 2)
        .padding(.trailing, 12)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
    }
}
