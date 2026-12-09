import PreisfuchsDomain
import SwiftUI

/// Märkte vergleichen (Blatt aus der Liste): vollständige Märkte nach Summe, Märkte mit Lücken
/// getrennt, Aufteilung auf zwei Märkte nur, wenn sie alles abdeckt. Antippen wählt für die Liste.
struct MarketComparisonSheet: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""

    var body: some View {
        NavigationStack {
            Group {
                if let plan = model.listPlan {
                    content(plan)
                } else {
                    ContentUnavailableView(
                        "Deine Liste ist leer", systemImage: "basket",
                        description: Text("Füge Artikel hinzu, um Märkte zu vergleichen.")
                    )
                }
            }
            .korbloScreen()
            .navigationTitle("Märkte vergleichen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Schließen") { dismiss() } }
            }
        }
    }

    private func content(_ plan: ListPlan) -> some View {
        List {
            Section {
                Text("Wo ist deine Liste am günstigsten?")
                    .font(.title3.bold())
                    .accessibilityAddTraits(.isHeader)
                    .listRowBackground(Color.clear)
            }
            KorbloSection("Alle Artikel da") {
                if plan.completeMarkets.isEmpty {
                    Text("Kein Markt hat Preise für alle deine Artikel.")
                        .font(.subheadline)
                        .foregroundStyle(AppColors.inkSecondary)
                        .listRowBackground(AppColors.card)
                }
                ForEach(plan.completeMarkets) { market in marketRow(market, plan: plan) }
            }
            if !plan.partialMarkets.isEmpty {
                KorbloSection("Nicht alles da") {
                    ForEach(plan.partialMarkets) { market in marketRow(market, plan: plan) }
                }
            }
            if let split = plan.split {
                KorbloSection("Auf zwei Märkte aufteilen") {
                    splitRow(split, plan: plan)
                }
            }
            Section {
                if let storeID = plan.storeIDs.first {
                    let name = plan.name(of: storeID)
                    Button {
                        openRoute(to: name)
                    } label: {
                        Label("Route zu \(name)", systemImage: "map")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.bordered)
                    .tint(AppColors.accent)
                    .listRowBackground(Color.clear)
                }
            } footer: {
                Text("Summen sind Schätzungen aus Preisbeobachtungen. Bei unvollständigen Märkten fehlen Artikel in der Summe.")
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .listStyle(.insetGrouped)
    }

    private func marketRow(_ market: ListPlan.MarketOption, plan: ListPlan) -> some View {
        let selected = plan.mode == .store && plan.storeIDs.first == market.id
        let missing = market.missingProducts
        let meta: String? = market.isComplete
            ? (selected ? "gewählt" : nil)
            : "\(market.availableCount) von \(plan.items.count) · " + (missing.count == 1 ? "\(missing[0].name) fehlt" : "\(missing.count) Artikel fehlen")
        return Button {
            choose(market.id == cheapestID(plan) ? .auto : .store(market.id))
        } label: {
            HStack(spacing: 12) {
                radio(selected)
                VStack(alignment: .leading, spacing: 2) {
                    Text(market.retailer).font(.headline)
                    if let meta {
                        Text(meta)
                            .font(.caption.weight(market.isComplete ? .regular : .semibold))
                            .foregroundStyle(market.isComplete ? AppColors.inkSecondary : AppColors.accent)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(PriceFormatting.euro(market.total))
                        .font(.headline.monospacedDigit())
                        .foregroundStyle(market.isComplete ? AppColors.ink : AppColors.inkSecondary)
                    if !market.isComplete {
                        Text("unvollständig").font(.caption2).foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .fixedSize()
            }
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .listRowBackground(selected ? AppColors.soft : AppColors.card)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityHint("Wählt diesen Markt für deine Liste")
    }

    private func splitRow(_ split: ListPlan.Split, plan: ListPlan) -> some View {
        let selected = plan.mode == .split
        return Button {
            choose(.split)
        } label: {
            HStack(spacing: 12) {
                radio(selected)
                VStack(alignment: .leading, spacing: 2) {
                    Text(split.storeIDs.map { plan.name(of: $0) }.joined(separator: " + ")).font(.headline)
                    Text(split.saving > 0 ? "\(PriceFormatting.euro(split.saving)) günstiger, dafür zwei Wege" : "Alle Artikel in zwei Märkten")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(AppColors.savings)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text(PriceFormatting.euro(split.total))
                    .font(.headline.monospacedDigit())
                    .fixedSize()
            }
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .listRowBackground(selected ? AppColors.soft : AppColors.card)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityHint("Teilt deinen Einkauf auf diese zwei Märkte auf")
    }

    private func radio(_ selected: Bool) -> some View {
        Image(systemName: selected ? "largecircle.fill.circle" : "circle")
            .font(.title3)
            .foregroundStyle(selected ? AppColors.ink : AppColors.inkSecondary)
            .accessibilityHidden(true)
    }

    private func cheapestID(_ plan: ListPlan) -> String? {
        (plan.completeMarkets.first ?? plan.partialMarkets.first)?.id
    }

    /// Den günstigsten Markt zu wählen heißt: wieder automatisch. Die Wahl gilt für diese Liste.
    private func choose(_ choice: ListPlanChoice) {
        model.shoppingProgress.setPlanChoice(choice)
        dismiss()
    }

    /// Route in Apple Karten; mit gespeicherter PLZ zur Filiale in deiner Nähe.
    private func openRoute(to name: String) {
        var components = URLComponents()
        components.scheme = "https"
        components.host = "maps.apple.com"
        components.path = "/"
        let destination = LocationPreference.isValidPostalCode(postalCode) ? "\(name), \(postalCode)" : name
        components.queryItems = [URLQueryItem(name: "daddr", value: destination)]
        if let url = components.url { openURL(url) }
    }
}
