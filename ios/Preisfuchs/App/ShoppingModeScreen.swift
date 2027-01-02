import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

/// Einkaufen im Markt (Android `einkaufsmodus`): derselbe Plan wie im Korb (dieselben Preise, dieselbe
/// Summe). Oben der Fortschritt, darunter die Artikel nach Markt und Gang; mehrere Märkte stehen getrennt
/// („Zuerst Lidl“, „Dann Rewe“). Große Zeilen, ein Tipp hakt ab, der Bildschirm bleibt an. Unten fest
/// „Einkauf fertig“ mit dem Abschluss (`ShoppingDoneScreen`).
struct ShoppingModeScreen: View {
    let model: PriceListModel
    /// Meldet beim Schließen, ob der Abschluss „Einkauf erledigt!“ erreicht war (dann zählt der Korb einen Einkauf).
    var onClosed: (_ finished: Bool) -> Void = { _ in }
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @State private var previousIdleTimerDisabled = false
    @State private var ownsIdleTimer = false
    /// Stand beim Tippen auf „Einkauf fertig“; bleibt fest, auch wenn der Korb danach geleert wird.
    @State private var doneSummary: ShoppingDoneSummary?
    @State private var showingDone = false
    /// Der Abschluss wurde in diesem Einkaufsmodus mindestens einmal geöffnet.
    @State private var finished = false

    private var progress: ShoppingProgressStore { model.shoppingProgress }

    var body: some View {
        NavigationStack {
            Group {
                if let plan = model.listPlan {
                    content(plan)
                } else {
                    KorbloEmptyState(Wording.basketEmptyTitle, systemImage: "basket")
                        .padding(.horizontal, Metrics.page)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .frame(maxWidth: 820)
            .frame(maxWidth: .infinity)
            .korbloScreen()
            .navigationTitle(LocalizedStringKey(Wording.shoppingMode))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Schließen") { dismiss() }
                        .accessibilityIdentifier("shopping.close")
                }
            }
            .navigationDestination(isPresented: $showingDone) {
                if let doneSummary {
                    ShoppingDoneScreen(model: model, summary: doneSummary) { dismiss() }
                }
            }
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
            onClosed(finished)
            finished = false
        }
    }

    private func content(_ plan: ListPlan) -> some View {
        let done = plan.items.filter { progress.isChecked($0.id) }.count
        return ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.three) {
                header(plan, done: done)
                if let message = progress.message {
                    ListScreenWarningCard(text: message)
                }
                groups(plan)
                if done > 0 {
                    resetButton
                }
                Text(footnote)
                    .korbloText(11, relativeTo: .caption2)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.three)
            .padding(.bottom, Metrics.Space.five)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            doneBar(plan)
        }
    }

    // MARK: Kopf mit Fortschritt

    private func header(_ plan: ListPlan, done: Int) -> some View {
        let title = switch plan.storeIDs.count {
        case 0: "Einkaufen"
        case 1: "Einkaufen bei \(plan.storeNames)"
        default: "Einkaufen in \(plan.storeIDs.count) Läden"
        }
        let estimate = plan.storeIDs.isEmpty ? ""
            : " · " + (plan.partialTotalLabel.map { "\($0): " } ?? "") + "ca. " + PriceFormatting.euro(plan.total)
        let state = "\(done) von \(plan.items.count) erledigt"
        return VStack(alignment: .leading, spacing: Metrics.Space.three) {
            HStack(alignment: .center, spacing: Metrics.Space.three) {
                if plan.storeIDs.count == 1, let storeID = plan.storeIDs.first {
                    StoreBadge(retailer: storeID, size: 44)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .korbloDisplay(24, relativeTo: .title2)
                        .foregroundStyle(AppColors.ink)
                        .accessibilityAddTraits(.isHeader)
                    Text(state + estimate)
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                        .accessibilityIdentifier("shopping.progress")
                }
                Spacer(minLength: 0)
            }
            ShoppingModeProgressBar(done: done, total: plan.items.count)
        }
    }

    // MARK: Artikel nach Markt und Gang

    @ViewBuilder
    private func groups(_ plan: ListPlan) -> some View {
        if plan.mode == .split || (plan.usesLowestPrices && !plan.storeIDs.isEmpty && !plan.isComplete) {
            let stores = plan.itemsByStore
            ForEach(Array(stores.enumerated()), id: \.element.id) { index, group in
                storeHeader(group, plan: plan, index: index, count: stores.count)
                    .padding(.top, index == 0 ? 0 : Metrics.Space.two)
                categorySections(group.items)
            }
            if plan.usesLowestPrices && !plan.isComplete {
                Kicker("Ohne beobachteten Preis")
                categorySections(plan.items.filter { $0.observation == nil })
            }
        } else {
            categorySections(plan.items)
        }
    }

    private func storeHeader(_ group: ListPlan.StoreGroup, plan: ListPlan, index: Int, count: Int) -> some View {
        let sum = group.items.compactMap(\.lineTotal).reduce(Decimal(0), +)
        let open = group.items.filter { !progress.isChecked($0.id) }.count
        let state = open == 0 && !group.items.isEmpty ? " · erledigt" : ""
        let lead = index == 0 ? "Zuerst" : (count > 2 && index == count - 1 ? "Zuletzt" : "Dann")
        let title = "\(lead) \(plan.name(of: group.storeID))"
        let meta = "\(Wording.articleCount(group.items.count)) · ca. \(PriceFormatting.euro(sum))\(state)"
        return HStack(alignment: .center, spacing: 10) {
            StoreBadge(retailer: group.storeID, size: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .korbloText(17, .heavy, relativeTo: .headline)
                Text(meta)
                    .korbloText(12, relativeTo: .caption)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(AppColors.ink)
        .padding(Metrics.Inset.compact)
        .background(AppColors.butter, in: RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        .accessibilityIdentifier("shopping.store.\(group.storeID)")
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
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Kicker(category)
                    .padding(.top, Metrics.Space.one)
                ForEach(items.filter { $0.product.category == category }) { item in
                    ShoppingModeRow(item: item, progress: progress)
                }
            }
        }
    }

    private var resetButton: some View {
        Button {
            progress.resetChecks()
        } label: {
            Text("Alle Haken zurücksetzen")
                .underline()
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
                .frame(minHeight: Metrics.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("shopping.resetChecks")
    }

    /// Summen sind Beobachtungen, keine Garantie (AGENTS.md).
    private var footnote: String {
        let note = model.origin == .demo
            ? "Geschätzte Summe aus beobachteten Preisen, teils Demo-Daten."
            : "Geschätzte Summe aus Preisbeobachtungen mit dem angegebenen Datum."
        return "\(note) Im Markt kann der Preis abweichen. Der Bildschirm bleibt im \(Wording.shoppingMode) an."
    }

    // MARK: Abschluss

    /// Fester Knopf unten: „Einkauf fertig“ öffnet den Abschluss.
    private func doneBar(_ plan: ListPlan) -> some View {
        Button(LocalizedStringKey(Wording.shoppingDone)) { finish(plan) }
            .buttonStyle(.korbloPrimary)
            .accessibilityIdentifier("shopping.done")
            .padding(.horizontal, Metrics.page)
            .padding(.vertical, Metrics.Space.three)
            .frame(maxWidth: .infinity)
            .background(AppColors.card)
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(AppColors.divider)
                    .frame(height: 1)
                    .accessibilityHidden(true)
            }
    }

    private func finish(_ plan: ListPlan) {
        let checkedIDs = Set(plan.items.map(\.id).filter { progress.isChecked($0) })
        // Je Einkaufsmodus zählt der Einkauf einmal für „Oft gekauft“, auch wenn der Abschluss zweimal aufgeht.
        if !finished { model.recordShoppingTrip(plan: plan, checkedIDs: checkedIDs) }
        doneSummary = ShoppingDoneSummary(plan: plan, checkedIDs: checkedIDs)
        showingDone = true
        finished = true
    }

    private func updateIdleTimer() {
        guard ownsIdleTimer else { return }
        UIApplication.shared.isIdleTimerDisabled = scenePhase == .active ? true : previousIdleTimerDisabled
    }
}

/// Fortschritt des Einkaufs als Balken in Minze.
private struct ShoppingModeProgressBar: View {
    let done: Int
    let total: Int

    private var fraction: CGFloat {
        total > 0 ? min(1, CGFloat(done) / CGFloat(total)) : 0
    }

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(AppColors.divider)
                Capsule()
                    .fill(AppColors.savingsFill)
                    .frame(width: proxy.size.width * fraction)
            }
        }
        .frame(height: 8)
        .animation(.snappy(duration: 0.25), value: done)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Fortschritt")
        .accessibilityValue(Text(verbatim: "\(done) von \(total) erledigt"))
    }
}

/// Eine große Abhak-Zeile; Preis und Summe kommen aus dem Einkaufsplan (wie im Korb).
/// Erledigte Artikel stehen durchgestrichen und gedämpft.
private struct ShoppingModeRow: View {
    let item: ListPlan.Item
    let progress: ShoppingProgressStore

    /// Packung, bei Basics der Artikel hinter dem Preis („Milbona Butter“) und bei mehreren der Einzelpreis.
    private var detail: String {
        var parts: [String] = []
        if !item.product.packageSize.isEmpty { parts.append(item.product.packageSize) }
        guard let observation = item.observation else {
            parts.append("hier kein Preis bekannt")
            return parts.joined(separator: " · ")
        }
        if let article = observation.productName, !article.isEmpty { parts.append(article) }
        if item.quantity > 1 { parts.append("je \(PriceFormatting.euro(observation.price))") }
        return parts.joined(separator: " · ")
    }

    private var spokenLabel: String {
        var parts = ["\(item.quantity) × \(item.product.name)"]
        if !detail.isEmpty { parts.append(detail) }
        if let total = item.lineTotal { parts.append(PriceFormatting.euro(total)) }
        if let observation = item.observation { parts.append(ObservedDate.accessibilityText(for: observation)) }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        let checked = progress.isChecked(item.id)
        Button {
            progress.toggle(item.id)
        } label: {
            HStack(alignment: .center, spacing: Metrics.Space.two) {
                CheckCircle(checked: checked)
                    .frame(width: Metrics.touch, height: Metrics.touch)
                ProductImage(url: item.product.imageURL, category: item.product.category, size: 44)
                    .opacity(checked ? 0.55 : 1)
                texts(checked: checked)
                prices(checked: checked)
            }
            .padding(.vertical, Metrics.Space.two)
            .padding(.leading, Metrics.Space.one)
            .padding(.trailing, Metrics.Inset.row)
            .frame(minHeight: 68)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spokenLabel)
        .accessibilityValue(checked ? "abgehakt" : "offen")
        .accessibilityHint("Doppeltippen ändert den Abhakstatus")
        .accessibilityIdentifier("shopping.item.\(item.id)")
    }

    private func texts(checked: Bool) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: "\(item.quantity) × \(item.product.name)")
                .strikethrough(checked)
                .korbloText(16, .heavy, relativeTo: .callout)
                .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                .lineLimit(3)
            if !detail.isEmpty {
                Text(detail)
                    .korbloText(12, item.observation == nil ? .bold : .regular, relativeTo: .caption)
                    .foregroundStyle(item.observation == nil ? AppColors.warning : AppColors.inkSecondary)
                    .lineLimit(2)
            }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Zeilensumme in Fredoka und darunter nur das Datum der Beobachtung (AGENTS.md).
    private func prices(checked: Bool) -> some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(item.lineTotal.map { PriceFormatting.euro($0) } ?? "–")
                .korbloDisplay(18, relativeTo: .headline)
                .foregroundStyle(item.lineTotal == nil || checked ? AppColors.inkSecondary : AppColors.ink)
            if let observation = item.observation {
                ObservedDate(observation: observation)
            }
        }
        .fixedSize()
    }
}
