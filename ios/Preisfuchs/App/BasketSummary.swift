import PreisfuchsDomain
import SwiftUI

/// Ergebnis-Karte oben im Korb mit der Wahl zwischen einem Laden und dem günstigsten Preis je Artikel.
/// „Einkaufen“ übernimmt denselben Plan samt Summe aus Preisbeobachtungen.
struct ListAnswerCard: View {
    let plan: ListPlan
    @Environment(\.appLanguage) private var language
    var canStartShopping = true
    let start: () -> Void
    let choose: (ListPlanChoice) -> Void
    let resetChoice: () -> Void

    /// Eine Alternative unter dem Ergebnis: ein anderer Markt oder die Aufteilung auf zwei Märkte.
    struct Alternative: Identifiable, Equatable {
        let storeIDs: [String]
        let name: String
        let totalCents: Int
        /// Artikel ohne Preis in diesem Markt (0 = vollständig).
        let missingCount: Int
        /// Ersparnis der Aufteilung gegenüber dem Plan in Cent; nil bei einem einzelnen Markt.
        let savingCents: Int?
        let choice: ListPlanChoice
        var id: String { storeIDs.joined(separator: "+") }
    }

    private var hasPrices: Bool { !plan.storeIDs.isEmpty }

    /// Höchstens zwei Alternativen: zuerst der Tipp „zwei Märkte“, wenn er spürbar spart, dann die nächsten
    /// vollständigen Märkte nach Summe, danach Märkte mit Lücken. Märkte des Plans selbst stehen nicht darin.
    nonisolated static func alternatives(_ plan: ListPlan, limit: Int = 2) -> [Alternative] {
        var result: [Alternative] = []
        if let tip = plan.splitTip {
            result.append(Alternative(storeIDs: tip.storeIDs, name: tip.storeIDs.map { plan.name(of: $0) }.joined(separator: " + "),
                                      totalCents: tip.totalCents, missingCount: 0, savingCents: tip.savingCents,
                                      choice: .split))
        }
        for market in plan.completeMarkets + plan.partialMarkets where !plan.storeIDs.contains(market.id) {
            result.append(Alternative(storeIDs: [market.id], name: market.retailer, totalCents: market.totalCents,
                                      missingCount: market.missingProducts.count, savingCents: nil,
                                      choice: .store(market.id)))
        }
        return Array(result.prefix(limit))
    }

    /// Älteste Beobachtung hinter der Summe: Das Datum an der Summe verspricht nie mehr Aktualität, als der
    /// älteste Preis hergibt. Die einzelnen Daten stehen an den Artikeln.
    private var oldestObservation: Date? {
        plan.items.compactMap { $0.observation?.observedAt }.min()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if hasPrices {
                priceChoices
                answer
                let alternatives = Self.alternatives(plan)
                if !alternatives.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(alternatives) { alternative in
                            AlternativeRow(alternative: alternative) { choose(alternative.choice) }
                        }
                    }
                }
            } else {
                noPrices
            }
            actions
        }
        .padding(.vertical, Metrics.Inset.card)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloSurface(radius: Metrics.Radius.xl, fill: AppColors.butter)
    }

    private var priceChoices: some View {
        HStack(spacing: Metrics.Space.two) {
            priceChoice("Ein Laden", choice: .singleStore, selected: plan.mode == .store && !plan.usesLowestPrices,
                        id: "list.plan.single")
            priceChoice("Günstigster Preis je Artikel", choice: .cheapestPerItem, selected: plan.usesLowestPrices,
                        id: "list.plan.cheapest")
        }
    }

    private func priceChoice(_ label: String, choice: ListPlanChoice, selected: Bool, id: String) -> some View {
        Button { choose(choice) } label: {
            Text(LocalizedStringKey(label))
                .korbloText(13, .bold, relativeTo: .footnote)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .foregroundStyle(selected ? AppColors.onInverse : AppColors.ink)
                .padding(Metrics.Space.one)
                .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                .background(selected ? AppColors.inverse : AppColors.card,
                            in: RoundedRectangle(cornerRadius: Metrics.Radius.medium))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier(id)
    }

    // MARK: Antwort

    /// Kernaussage („Am günstigsten“ nur bei vollständigem Markt, `ListPlan.headline`), Märkte und Summe; fehlen
    /// Preise, steht unter der Summe „Teilsumme (…)“, die Zeilen nennen die Lücken.
    private var answer: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Kicker(language.planHeadline(plan))
            if plan.storeIDs.count == 1 {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .center, spacing: Metrics.Space.three) {
                        storeLine.fixedSize()
                        Spacer(minLength: 0)
                        totalColumn(alignment: .trailing).fixedSize()
                    }
                    stackedAnswer
                }
            } else {
                stackedAnswer
            }
            if plan.mode == .store && !plan.usesLowestPrices && plan.completeMarkets.isEmpty {
                Text("Kein Laden mit Preisen für alle Artikel")
                    .korbloText(13, .semibold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("list.plan.summary")
    }

    private var stackedAnswer: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            storeLine
            totalColumn(alignment: .trailing)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
    }

    private var storeLine: some View {
        HStack(spacing: 10) {
            if plan.storeIDs.count == 1, let storeID = plan.storeIDs.first {
                StoreBadge(retailer: storeID, size: 40)
            }
            Text(plan.storeNames)
                .korbloText(17, .heavy, relativeTo: .headline)
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    /// Summe groß in Fredoka; darunter bei Lücken „Teilsumme (…)“ und klein nur das Datum (AGENTS.md).
    private func totalColumn(alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 2) {
            HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.one) {
                Text("ca.")
                    .korbloText(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                Text(PriceFormatting.euro(plan.total))
                    .korbloDisplay(28, bold: true)
                    .foregroundStyle(AppColors.ink)
            }
            Text(language.partialTotal(plan) ?? language.text("%lld von %lld Artikeln mit Preis",
                     fallback: "%lld von %lld Artikeln mit Preis", plan.pricedCount, plan.items.count))
                .korbloText(12, .bold, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
            if let oldestObservation {
                ObservedDate(date: oldestObservation)
            }
        }
    }

    // MARK: Noch keine Preise

    private var noPrices: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Text("Noch keine Preise")
                .korbloDisplay(21)
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            if canStartShopping {
                Text("Du kannst deinen Korb trotzdem als Einkaufsliste nutzen.")
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
    }

    // MARK: Knöpfe

    /// Hauptknopf „Einkaufen“ (auch ohne Preise, damit sich abhaken lässt); nach eigener Wahl leise zurück zum
    /// günstigsten Markt.
    private var actions: some View {
        VStack(spacing: Metrics.Space.one) {
            if canStartShopping {
                Button(action: start) {
                    Label("Einkaufen", systemImage: "cart")
                }
                .buttonStyle(.korbloPrimary)
                .accessibilityHint("Öffnet den Einkaufsmodus")
                .accessibilityIdentifier("list.startShopping")
            }
            if hasPrices && plan.isChosen {
                Button(action: resetChoice) {
                    Text("Automatisch wählen")
                        .korbloText(13, .bold, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Wählt wieder automatisch einen passenden Einkaufsplan")
                .accessibilityIdentifier("list.resetChoice")
            }
        }
    }
}

/// Kleine Zeile einer Alternative: Logo, Name, Lücke oder Ersparnis, rechts die Summe. Tippen wählt sie.
private struct AlternativeRow: View {
    let alternative: ListAnswerCard.Alternative
    let choose: () -> Void

    private var total: String { PriceFormatting.euro(Decimal(alternative.totalCents) / 100) }

    private var note: String? {
        if let saving = alternative.savingCents, saving > 0 {
            return "spart \(PriceFormatting.euro(Decimal(saving) / 100))"
        }
        if alternative.missingCount > 0 {
            return alternative.missingCount == 1 ? "Für 1 Artikel fehlt ein Preis" : "Für \(alternative.missingCount) Artikel fehlen Preise"
        }
        return nil
    }

    var body: some View {
        Button(action: choose) {
            HStack(spacing: Metrics.Space.two) {
                HStack(spacing: 2) {
                    ForEach(alternative.storeIDs, id: \.self) { StoreBadge(retailer: $0, size: 24) }
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text(alternative.name)
                        .korbloText(14, .bold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(1)
                    if let note {
                        Text(note)
                            .korbloText(12, .bold, relativeTo: .caption)
                            .foregroundStyle(alternative.savingCents != nil ? AppColors.savings : AppColors.inkSecondary)
                    }
                }
                Spacer(minLength: Metrics.Space.two)
                Text("ca. \(total)")
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
                    .fixedSize()
                Image(systemName: "chevron.right")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(AppColors.inkSecondary)
                    .accessibilityHidden(true)
            }
            .frame(minHeight: Metrics.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityLabel([alternative.name, note, "ca. \(total)"].compactMap { $0 }.joined(separator: ", "))
        .accessibilityHint("Wählt diese Alternative für deinen Korb")
        .accessibilityIdentifier("list.alternative.\(alternative.id)")
    }
}
