import PreisfuchsDomain
import SwiftUI

/// Die eine Antwort oben in der Liste: wo der Einkauf am günstigsten ist, wie vollständig, und los
/// (docs/LISTE_PLAN.md). Alle Zahlen stammen aus dem Einkaufsplan der Liste.
struct ListAnswerCard: View {
    let plan: ListPlan
    let start: () -> Void
    let compare: () -> Void
    let resetChoice: () -> Void

    private var isSplit: Bool { plan.mode == .split }
    /// „Am günstigsten“ nur bei vollständigem Markt, sonst „Die meisten Artikel bei“ (`ListPlan.headline`).
    private var lead: String { plan.headline }
    private var startLabel: String { isSplit ? "Einkaufen in 2 Märkten" : "Einkaufen bei \(plan.storeNames)" }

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

    var body: some View {
        if plan.storeIDs.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                Text("Noch keine Preise").font(.headline)
                Text("Für deine Artikel liegen noch keine Preisbeobachtungen vor. Sobald es welche gibt, siehst du hier, wo dein Einkauf am günstigsten ist.")
                    .font(.subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 20))
        } else {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(lead.uppercased())
                        .font(.caption.weight(.bold))
                        .foregroundStyle(AppColors.inkSecondary)
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            storeName
                            Spacer(minLength: 0)
                            totalText
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            storeName
                            totalText
                        }
                    }
                    Text(plan.coverageText)
                        .font(.subheadline.weight(plan.isComplete ? .regular : .semibold))
                        .foregroundStyle(plan.isComplete ? AppColors.ink : AppColors.accent)
                    if let runnerUpText {
                        Text(runnerUpText).font(.subheadline)
                    }
                }
                .accessibilityElement(children: .combine)

                Button(action: start) {
                    Text(startLabel)
                        .font(.headline)
                        .multilineTextAlignment(.center)
                        // Weiß auf Tomate (5,5:1), nicht die Textfarbe der Karte.
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.borderedProminent)
                .tint(AppColors.action)
                .accessibilityIdentifier("list.startShopping")

                HStack {
                    Button("Alle Märkte vergleichen ›", action: compare)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(AppColors.accent)
                        .frame(minHeight: 44)
                    Spacer(minLength: 8)
                    if plan.isChosen {
                        Button(isSplit ? "Nur ein Markt" : "Günstigsten nehmen", action: resetChoice)
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(AppColors.inkSecondary)
                            .frame(minHeight: 44)
                            .accessibilityHint("Nimmt wieder automatisch den günstigsten Markt")
                    }
                }
                .buttonStyle(.plain)
            }
            .padding(16)
            .foregroundStyle(AppColors.ink)
            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 20))
        }
    }

    private var storeName: some View {
        Text(plan.storeNames).font(.title3.bold())
    }

    private var totalText: some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text("ca. \(PriceFormatting.euro(plan.total))")
                .font(.title2.bold().monospacedDigit())
            // Bei Lücken ist die Summe nur ein Teil der Liste.
            if let label = plan.partialTotalLabel {
                Text(label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .fixedSize()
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
                Text(text)
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.caption.weight(.semibold))
            }
            .foregroundStyle(AppColors.savings)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(minHeight: 44)
            .background(AppColors.savings.opacity(0.12), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(text)
        .accessibilityHint("Teilt deinen Einkauf auf diese zwei Märkte auf")
    }
}
