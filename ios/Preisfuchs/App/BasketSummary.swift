import PreisfuchsDomain
import SwiftUI

/// Der Einkaufsplan oben im Korb: wo der Einkauf am günstigsten ist, wie vollständig, und los
/// (docs/LISTE_PLAN.md). Butter-Karte wie in der Android-App; alle Zahlen stammen aus dem Einkaufsplan.
/// Die Summe ist eine Schätzung aus Preisbeobachtungen („ca.“), keine Garantie. Die Karte steht nur im
/// Korb, nicht auf der Startseite (Betreiberentscheidung 12.12.2026).
struct ListAnswerCard: View {
    let plan: ListPlan
    let start: () -> Void
    let compare: () -> Void
    let resetChoice: () -> Void

    private var isSplit: Bool { plan.mode == .split }
    private var hasPrices: Bool { !plan.storeIDs.isEmpty }
    private var resetTitle: String { isSplit ? "Nur ein Markt" : "Günstigsten nehmen" }

    private var runnerUpText: String? {
        if let runnerUp = plan.runnerUp {
            let name = plan.name(of: runnerUp.storeID)
            if runnerUp.difference > 0 { return "\(name) wäre \(PriceFormatting.euro(runnerUp.difference)) teurer" }
            if runnerUp.difference < 0 { return "\(name) wäre \(PriceFormatting.euro(-runnerUp.difference)) günstiger" }
            return "\(name) kostet gleich viel"
        }
        if isSplit, let split = plan.split, split.saving > 0 {
            return "\(PriceFormatting.euro(split.saving)) günstiger als ein Markt, dafür zwei Wege"
        }
        return nil
    }

    /// Älteste Beobachtung hinter der Summe: Das Datum an der Summe verspricht nie mehr Aktualität, als der
    /// älteste Preis hergibt. Die einzelnen Daten stehen an den Artikeln.
    private var oldestObservation: Date? {
        plan.items.compactMap { $0.observation?.observedAt }.min()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if hasPrices {
                answer
            } else {
                noPrices
            }
            actions
        }
        .padding(.vertical, Metrics.Inset.card)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.butter, in: RoundedRectangle(cornerRadius: Metrics.Radius.xl, style: .continuous))
    }

    // MARK: Antwort

    /// Kernaussage („Am günstigsten“ nur bei vollständigem Markt, `ListPlan.headline`), Märkte, Summe, Abdeckung.
    private var answer: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Kicker(plan.headline)
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: Metrics.Space.three) {
                    storeLine
                    Spacer(minLength: 0)
                    totalColumn(alignment: .trailing).fixedSize()
                }
                VStack(alignment: .leading, spacing: Metrics.Space.two) {
                    storeLine
                    totalColumn(alignment: .leading)
                }
            }
            coverage
        }
        .accessibilityElement(children: .combine)
    }

    private var storeLine: some View {
        HStack(spacing: 10) {
            HStack(spacing: Metrics.Space.one) {
                ForEach(plan.storeIDs, id: \.self) { storeID in
                    StoreBadge(retailer: storeID, size: 44)
                }
            }
            Text(plan.storeNames)
                .korbloText(17, .heavy, relativeTo: .headline)
                .foregroundStyle(AppColors.ink)
                .lineLimit(2)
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
                    .font(.displayBold(30))
                    .foregroundStyle(AppColors.ink)
            }
            if let label = plan.partialTotalLabel {
                Text(label)
                    .korbloText(12, .bold, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            if let oldestObservation {
                ObservedDate(date: oldestObservation)
            }
        }
    }

    private var coverage: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(plan.coverageText)
                .korbloText(13, plan.isComplete ? .regular : .bold, relativeTo: .footnote)
                .foregroundStyle(plan.isComplete ? AppColors.ink : AppColors.warning)
            if let runnerUpText {
                Text(runnerUpText)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
            }
        }
    }

    // MARK: Noch keine Preise

    private var noPrices: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Text("Noch keine Preise")
                .font(.display(21))
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            Text("Für deine Artikel liegen noch keine Preisbeobachtungen vor. Sobald es welche gibt, siehst du hier, wo dein Einkauf am günstigsten ist.")
                .korbloText(14, relativeTo: .subheadline)
                .lineSpacing(3)
                .foregroundStyle(AppColors.ink)
        }
    }

    // MARK: Knöpfe

    /// Hauptknopf „Einkaufsmodus“ (auch ohne Preise, damit sich abhaken lässt), Nebenknopf „Märkte vergleichen“.
    private var actions: some View {
        VStack(spacing: Metrics.Space.two) {
            Button(Wording.shoppingMode, action: start)
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("list.startShopping")
            if hasPrices {
                Button("Märkte vergleichen", action: compare)
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("list.compareMarkets")
            }
            if hasPrices && plan.isChosen {
                Button(action: resetChoice) {
                    Text(resetTitle)
                        .korbloText(13, .bold, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Nimmt wieder automatisch den günstigsten Markt")
                .accessibilityIdentifier("list.resetChoice")
            }
        }
    }
}

/// Leiser Vorschlag, wenn zwei Märkte spürbar sparen (ab `ListPlan.splitTipMinimum`).
struct SplitTipRow: View {
    let plan: ListPlan
    let tip: ListPlan.Split
    let choose: () -> Void

    private var text: String {
        "Tipp: \(tip.storeIDs.map { plan.name(of: $0) }.joined(separator: " + ")) sparen \(PriceFormatting.euro(tip.saving)) mehr"
    }

    var body: some View {
        Button(action: choose) {
            HStack(spacing: 10) {
                Image(systemName: "arrow.left.arrow.right")
                    .font(.system(size: 15, weight: .semibold))
                    .accessibilityHidden(true)
                Text(text)
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .accessibilityHidden(true)
            }
            .foregroundStyle(AppColors.savings)
            .padding(.horizontal, Metrics.Space.four)
            .padding(.vertical, Metrics.Space.two)
            .frame(minHeight: Metrics.touch)
            .background(AppColors.savingsSoft, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(text)
        .accessibilityHint("Teilt deinen Einkauf auf diese zwei Märkte auf")
        .accessibilityIdentifier("list.splitTip")
    }
}
