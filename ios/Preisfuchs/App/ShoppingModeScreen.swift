import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

/// Einkaufen im Markt: derselbe Plan wie in der Liste (dieselben Preise, dieselbe Summe).
/// Bei zwei Märkten stehen die Artikel nach Laden getrennt („Zuerst Lidl“, „Dann Rewe“),
/// darin nach Gang. Große Zeilen, ein Tipp hakt ab, der Bildschirm bleibt an.
struct ShoppingModeScreen: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @State private var previousIdleTimerDisabled = false
    @State private var ownsIdleTimer = false

    private var progress: ShoppingProgressStore { model.shoppingProgress }

    var body: some View {
        NavigationStack {
            Group {
                if let plan = model.listPlan {
                    content(plan)
                } else {
                    ContentUnavailableView("Deine Liste ist leer", systemImage: "basket")
                }
            }
            .korbloScreen()
            .navigationTitle("Einkaufsmodus")
            .navigationBarTitleDisplayMode(.inline)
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
    }

    private func content(_ plan: ListPlan) -> some View {
        let done = plan.items.filter { progress.isChecked($0.id) }.count
        let estimate = plan.storeIDs.isEmpty ? ""
            : " · " + (plan.partialTotalLabel.map { "\($0): " } ?? "") + "ca. " + PriceFormatting.euro(plan.total)
        let note = model.origin == .demo
            ? "Geschätzte Summe aus beobachteten Preisen, teils Demo-Daten."
            : "Geschätzte Summe aus Preisbeobachtungen mit dem angegebenen Datum."
        return List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text(plan.storeIDs.isEmpty ? "Einkaufen" : "Einkaufen bei \(plan.storeNames)")
                        .font(.title2.bold())
                        .accessibilityAddTraits(.isHeader)
                    Text("\(done) von \(plan.items.count) erledigt\(estimate)")
                        .font(.subheadline)
                        .foregroundStyle(AppColors.inkSecondary)
                    ProgressView(value: Double(done), total: Double(max(1, plan.items.count)))
                        .tint(AppColors.savings)
                        .accessibilityLabel("Fortschritt")
                    if let message = progress.message {
                        Text(message).font(.footnote).foregroundStyle(AppColors.accent)
                    }
                }
                .padding(.vertical, 4)
                .listRowBackground(AppColors.soft)
            }
            if plan.mode == .split {
                ForEach(Array(plan.itemsByStore.enumerated()), id: \.element.id) { index, group in
                    Section {
                        storeHeader(group, plan: plan, first: index == 0)
                    }
                    categorySections(group.items)
                }
            } else {
                categorySections(plan.items)
            }
            Section {
                Button("Alle Haken zurücksetzen") { progress.resetChecks() }
                    .listRowBackground(AppColors.card)
            } footer: {
                Text("\(note) Im Markt kann der Preis abweichen. Der Bildschirm bleibt im Einkaufsmodus an.")
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .listStyle(.insetGrouped)
    }

    private func storeHeader(_ group: ListPlan.StoreGroup, plan: ListPlan, first: Bool) -> some View {
        let sum = group.items.compactMap(\.lineTotal).reduce(Decimal(0), +)
        let open = group.items.filter { !progress.isChecked($0.id) }.count
        let state = open == 0 && !group.items.isEmpty ? " · erledigt" : ""
        let lead = first ? "Zuerst" : "Dann"
        return VStack(alignment: .leading, spacing: 2) {
            Text("\(lead) \(plan.name(of: group.storeID))").font(.title3.bold())
            Text("\(group.items.count) Artikel · ca. \(PriceFormatting.euro(sum))\(state)")
                .font(.subheadline)
        }
        .padding(.vertical, 4)
        .listRowBackground(AppColors.soft)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    /// Artikel nach Gang (Kategorie) in Markt-Reihenfolge, unbekannte alphabetisch dahinter.
    @ViewBuilder
    private func categorySections(_ items: [ListPlan.Item]) -> some View {
        let order = model.categories
        let categories = Set(items.map(\.product.category)).sorted { left, right in
            let leftIndex = order.firstIndex(of: left) ?? Int.max
            let rightIndex = order.firstIndex(of: right) ?? Int.max
            return leftIndex == rightIndex ? left.localizedStandardCompare(right) == .orderedAscending : leftIndex < rightIndex
        }
        ForEach(categories, id: \.self) { category in
            KorbloSection(category) {
                ForEach(items.filter { $0.product.category == category }) { item in
                    ShoppingModeRow(item: item, progress: progress)
                }
            }
        }
    }

    private func updateIdleTimer() {
        guard ownsIdleTimer else { return }
        UIApplication.shared.isIdleTimerDisabled = scenePhase == .active ? true : previousIdleTimerDisabled
    }
}

/// Eine große Abhak-Zeile; Preis und Summe kommen aus dem Einkaufsplan (wie in der Liste).
private struct ShoppingModeRow: View {
    let item: ListPlan.Item
    let progress: ShoppingProgressStore

    private var detail: String {
        guard let observation = item.observation else { return "\(item.product.packageSize) · hier kein Preis bekannt" }
        return item.quantity > 1
            ? "\(item.product.packageSize) · je \(PriceFormatting.euro(observation.price))"
            : item.product.packageSize
    }

    private var spokenLabel: String {
        let price = item.lineTotal.map { ", " + PriceFormatting.euro($0) } ?? ""
        return "\(item.quantity) × \(item.product.name), \(detail)\(price)"
    }

    var body: some View {
        let checked = progress.isChecked(item.id)
        Button {
            progress.toggle(item.id)
        } label: {
            HStack(spacing: 12) {
                Image(systemName: checked ? "checkmark.circle.fill" : "circle")
                    .font(.largeTitle)
                    .foregroundStyle(checked ? AppColors.savings : AppColors.inkSecondary)
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(item.quantity) × \(item.product.name)")
                        .font(.title3.weight(.semibold))
                        .strikethrough(checked)
                        .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                    Text(detail)
                        .font(.subheadline)
                        .foregroundStyle(item.observation == nil ? AppColors.accent : AppColors.inkSecondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(item.lineTotal.map { PriceFormatting.euro($0) } ?? "–")
                        .font(.title3.bold().monospacedDigit())
                        .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                    if let observation = item.observation {
                        ObservedDate(observation: observation)
                    }
                }
                .fixedSize()
            }
            .frame(minHeight: 64)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .listRowBackground(AppColors.card)
        .accessibilityLabel(spokenLabel)
        .accessibilityValue(checked ? "abgehakt" : "offen")
        .accessibilityHint("Doppeltippen ändert den Abhakstatus")
    }
}
