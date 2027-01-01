import PreisfuchsDomain
import SwiftUI

/// Märkte vergleichen (Blatt aus dem Korb): vollständige Märkte nach Summe, Märkte mit Lücken getrennt,
/// Aufteilung auf zwei Märkte nur, wenn sie alles abdeckt. Antippen wählt den Markt für den Korb.
/// Die Reihenfolge kommt unverändert aus dem Einkaufsplan (`ListPlan`) und folgt nur dem Preis.
struct MarketComparisonSheet: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.appLanguage) private var language
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""

    private let chooseHint: LocalizedStringKey = "Wählt diesen Markt für deinen Korb"

    var body: some View {
        NavigationStack {
            Group {
                if let plan = model.listPlan {
                    content(plan)
                } else {
                    KorbloEmptyState(Wording.basketEmptyTitle, text: "Füge Artikel hinzu, um Märkte zu vergleichen.",
                                     systemImage: "basket")
                        .padding(.horizontal, Metrics.page)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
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
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Text("Wo ist dein Korb am günstigsten?")
                    .korbloText(.sectionTitle)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityAddTraits(.isHeader)
                completeSection(plan)
                partialSection(plan)
                splitSection(plan)
                footer(plan)
            }
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.three)
            .padding(.bottom, Metrics.Space.six)
        }
    }

    // MARK: Abschnitte

    @ViewBuilder
    private func completeSection(_ plan: ListPlan) -> some View {
        Kicker("Alle Artikel da")
            .padding(.top, Metrics.Space.two)
        if plan.completeMarkets.isEmpty {
            Text("Kein Markt hat Preise für alle deine Artikel.")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
        }
        ForEach(plan.completeMarkets) { market in
            marketRow(market, plan: plan)
        }
    }

    @ViewBuilder
    private func partialSection(_ plan: ListPlan) -> some View {
        if !plan.partialMarkets.isEmpty {
            Kicker("Nicht alles da")
                .padding(.top, Metrics.Space.two)
            ForEach(plan.partialMarkets) { market in
                marketRow(market, plan: plan)
            }
        }
    }

    @ViewBuilder
    private func splitSection(_ plan: ListPlan) -> some View {
        if let split = plan.split {
            Kicker("Auf zwei Märkte aufteilen")
                .padding(.top, Metrics.Space.two)
            splitRow(split, plan: plan)
        }
    }

    @ViewBuilder
    private func footer(_ plan: ListPlan) -> some View {
        if let storeID = plan.storeIDs.first {
            let name = plan.name(of: storeID)
            Button {
                openRoute(to: name)
            } label: {
                Label("Route zu \(name)", systemImage: "map")
            }
            .buttonStyle(.korbloSecondary)
            .padding(.top, Metrics.Space.three)
        }
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Image(systemName: "info.circle")
                .font(.system(size: 13))
                .accessibilityHidden(true)
            Text("Geschätzte Summen. Fehlende Artikel sind nicht eingerechnet.")
                .korbloText(.body)
        }
        .foregroundStyle(AppColors.inkSecondary)
        .padding(.top, Metrics.Space.two)
    }

    // MARK: Zeilen

    private func marketRow(_ market: ListPlan.MarketOption, plan: ListPlan) -> some View {
        let selected = plan.mode == .store && plan.storeIDs.first == market.id
        // „Am günstigsten“ gilt nur für Märkte mit allen Artikeln; bei gleicher Summe für jeden von ihnen.
        let cheapest = market.isComplete && market.totalCents == plan.completeMarkets.first?.totalCents
        let meta = metaText(market, plan: plan, selected: selected)
        return Button {
            choose(market.id == cheapestID(plan) ? .auto : .store(market.id))
        } label: {
            MarketComparisonChoice(
                storeIDs: [market.id],
                title: market.retailer,
                pill: cheapest ? language.text("Am günstigsten") : nil,
                meta: meta,
                metaColor: market.isComplete ? AppColors.inkSecondary : AppColors.warning,
                metaBold: !market.isComplete,
                amount: PriceFormatting.euro(market.total),
                amountColor: cheapest ? AppColors.savings : (market.isComplete ? AppColors.ink : AppColors.inkSecondary),
                amountNote: market.isComplete ? nil : language.text("unvollständig"),
                selected: selected
            )
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityHint(chooseHint)
        .accessibilityIdentifier("comparison.market.\(market.id)")
    }

    /// Zeile unter dem Namen: „gewählt“ oder bei Lücken „3 von 4 · Butter fehlt“.
    private func metaText(_ market: ListPlan.MarketOption, plan: ListPlan, selected: Bool) -> String? {
        if market.isComplete { return selected ? language.text("gewählt") : nil }
        let missing = market.missingProducts
        let what = missing.count == 1 ? language.text("%@ fehlt", fallback: "%@ fehlt", missing[0].name)
            : language.text("%lld Artikel fehlen", fallback: "%lld Artikel fehlen", missing.count)
        let available = language.text("%lld von %lld", fallback: "%lld von %lld", market.availableCount, plan.items.count)
        return "\(available) · \(what)"
    }

    private func splitRow(_ split: ListPlan.Split, plan: ListPlan) -> some View {
        let selected = plan.mode == .split
        let saving = split.saving > 0
            ? language.text("%@ günstiger, dafür zwei Wege", fallback: "%@ günstiger, dafür zwei Wege", PriceFormatting.euro(split.saving))
            : language.text("Alle Artikel in zwei Märkten")
        return Button {
            choose(.split)
        } label: {
            MarketComparisonChoice(
                storeIDs: split.storeIDs,
                title: split.storeIDs.map { plan.name(of: $0) }.joined(separator: " + "),
                meta: saving,
                metaColor: AppColors.savings,
                metaBold: true,
                amount: PriceFormatting.euro(split.total),
                selected: selected
            )
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityHint("Teilt deinen Einkauf auf diese zwei Märkte auf")
        .accessibilityIdentifier("comparison.split")
    }

    // MARK: Wahl

    private func cheapestID(_ plan: ListPlan) -> String? {
        (plan.completeMarkets.first ?? plan.partialMarkets.first)?.id
    }

    /// Den günstigsten Markt zu wählen heißt: wieder automatisch. Die Wahl gilt für diesen Korb.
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

/// Eine Wahl im Marktvergleich als Karte: Auswahlkreis, Logo (44 pt, bei zwei Märkten kleiner), Name,
/// darunter Pille und Hinweis, rechts die Summe in Fredoka. Die gewählte Karte liegt auf Butter.
private struct MarketComparisonChoice: View {
    let storeIDs: [String]
    let title: String
    var pill: String? = nil
    var meta: String? = nil
    var metaColor: Color = AppColors.inkSecondary
    var metaBold = false
    let amount: String
    var amountColor: Color = AppColors.ink
    var amountNote: String? = nil
    let selected: Bool
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var badgeSize: CGFloat { storeIDs.count > 1 ? 32 : 44 }

    var body: some View {
        HStack(alignment: .center, spacing: 10) {
            Circle()
                .strokeBorder(selected ? AppColors.ink : AppColors.checkRing, lineWidth: selected ? 6 : 2)
                .frame(width: 20, height: 20)
                .accessibilityHidden(true)
            HStack(spacing: Metrics.Space.one) {
                ForEach(storeIDs, id: \.self) { storeID in
                    StoreBadge(retailer: storeID, size: badgeSize)
                }
            }
            if dynamicTypeSize.prefersStackedLayout {
                VStack(alignment: .leading, spacing: Metrics.Space.two) {
                    names
                    sums
                }
            } else {
                names
                sums
            }
        }
        .padding(.vertical, Metrics.Space.two)
        .padding(.horizontal, 10)
        .frame(minHeight: 60)
        .background(selected ? AppColors.butter : AppColors.card,
                    in: RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
    }

    private var names: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .korbloText(.label)
                .foregroundStyle(AppColors.ink)
                .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
            if let pill {
                KorbloPill(pill, tone: .green)
            }
            if let meta {
                Text(meta)
                    .korbloText(metaBold ? .label : .body)
                    .foregroundStyle(metaColor)
                    .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
            }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var sums: some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(amount)
                .korbloDisplay(18, relativeTo: .headline)
                .foregroundStyle(amountColor)
            if let amountNote {
                Text(amountNote)
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .fixedSize()
    }
}
