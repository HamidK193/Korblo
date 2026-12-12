import PreisfuchsDomain
import SwiftUI

/// Stand eines Einkaufs im Moment von „Einkauf fertig“. Ein fester Wert, damit der Abschluss stehen
/// bleibt, auch wenn der Korb danach geleert wird. Gezählt werden die abgehakten Artikel; ist nichts
/// abgehakt, der ganze Korb.
struct ShoppingDoneSummary: Equatable, Sendable {
    /// Märkte des Plans in Einkaufsreihenfolge und ihre Namen („Lidl + Rewe“).
    let storeIDs: [String]
    let storeNames: String
    /// Verschiedene Artikel im Korb und wie viele davon abgehakt sind.
    let itemCount: Int
    let doneCount: Int
    /// Abgehakte Artikel, für „Nur erledigte entfernen“.
    let checkedIDs: Set<String>
    /// Geschätzte Summe der gezählten Artikel aus Preisbeobachtungen.
    let total: Decimal
    /// Gezählte Artikel mit und ohne bekannten Preis.
    let pricedCount: Int
    let unpricedCount: Int

    init(plan: ListPlan, checkedIDs: Set<String>) {
        let checked = plan.items.filter { checkedIDs.contains($0.id) }
        let counted = checked.isEmpty ? plan.items : checked
        let priced = counted.compactMap(\.lineTotal)
        storeIDs = plan.storeIDs
        storeNames = plan.storeNames
        itemCount = plan.items.count
        doneCount = checked.count
        self.checkedIDs = Set(checked.map(\.id))
        total = priced.reduce(Decimal(0), +)
        pricedCount = priced.count
        unpricedCount = counted.count - priced.count
    }

    /// Nur ein Teil ist abgehakt: Die Summe gilt dann für die erledigten Artikel.
    var isPartial: Bool { doneCount > 0 && doneCount < itemCount }
    var hasPrices: Bool { pricedCount > 0 }
}

/// Abschluss des Einkaufs (Android `einkauf-fertig`): Zusammenfassung mit geschätzter Summe, Anzahl der
/// Artikel und Märkten; darunter „Fertig“ und „Korb leeren“. Die Summe ist eine Schätzung aus
/// Preisbeobachtungen, kein Kassenbon.
struct ShoppingDoneScreen: View {
    let model: PriceListModel
    let summary: ShoppingDoneSummary
    /// Schließt den Einkaufsmodus und führt zurück in den Korb.
    let close: () -> Void
    @State private var confirmingEmpty = false

    /// Aus `Wording` zusammengesetzt, bis es ein eigenes Wort dafür gibt (Integrationswunsch).
    private var emptyLabel: String { "\(Wording.basket) leeren" }

    var body: some View {
        ScrollView {
            VStack(spacing: Metrics.Space.five) {
                heading
                summaryCard
                actions
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, Metrics.page)
            .padding(.vertical, Metrics.Space.five)
        }
        .korbloScreen()
        .navigationTitle(Wording.shoppingDone)
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog(Text(verbatim: "\(emptyLabel)?"), isPresented: $confirmingEmpty, titleVisibility: .visible) {
            Button(role: .destructive) {
                emptyBasket(onlyDone: false)
            } label: {
                Text(verbatim: "Alle \(Wording.articleCount(summary.itemCount)) entfernen")
            }
            if summary.isPartial {
                Button {
                    emptyBasket(onlyDone: true)
                } label: {
                    Text(verbatim: "Nur erledigte entfernen (\(summary.doneCount))")
                }
            }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Die Artikel verschwinden aus deinem Einkauf. Deine Favoriten bleiben.")
        }
    }

    // MARK: Kopf

    private var heading: some View {
        VStack(spacing: Metrics.Space.three) {
            IconBadge(systemImage: "checkmark.seal", size: 80)
            Text("Einkauf erledigt!")
                .font(.displayBold(26, relativeTo: .title))
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.center)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("shopping.done.title")
            if !summary.storeIDs.isEmpty {
                HStack(alignment: .center, spacing: Metrics.Space.two) {
                    ForEach(summary.storeIDs, id: \.self) { storeID in
                        StoreBadge(retailer: storeID, size: 32)
                    }
                    Text(summary.storeNames)
                        .korbloText(14, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Zusammenfassung

    private var summaryCard: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            totalBlock
            Rectangle()
                .fill(AppColors.divider)
                .frame(height: 1)
                .accessibilityHidden(true)
            line("Artikel", value: "\(summary.itemCount)")
            line("Erledigt", value: "\(summary.doneCount) von \(summary.itemCount)")
            if !summary.storeNames.isEmpty {
                line(summary.storeIDs.count == 1 ? "Markt" : "Märkte", value: summary.storeNames)
            }
            Text(note)
                .korbloText(11, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloCard()
    }

    /// Summe groß in Fredoka; immer mit „ca.“, weil sie aus Beobachtungen stammt.
    private var totalBlock: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Kicker(summary.isPartial ? "Summe der erledigten Artikel (geschätzt)" : "Summe (geschätzt)")
            if summary.hasPrices {
                Text(verbatim: "ca. \(PriceFormatting.euro(summary.total))")
                    .font(.displayBold(30, relativeTo: .largeTitle))
                    .foregroundStyle(AppColors.ink)
                    .accessibilityIdentifier("shopping.done.total")
            } else {
                Text("Noch keine Preisbeobachtung")
                    .korbloText(15, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private func line(_ title: String, value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.three) {
            Text(title)
                .korbloText(15, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            Spacer(minLength: Metrics.Space.two)
            Text(value)
                .korbloText(15, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }

    /// Summen sind Beobachtungen, keine Garantie (AGENTS.md).
    private var note: String {
        var text = "Berechnet aus beobachteten Preisen, nicht aus deinem Kassenbon. Der tatsächliche Betrag kann abweichen."
        if summary.unpricedCount > 0 {
            text += " \(Wording.articleCount(summary.unpricedCount)) ohne bekannten Preis sind nicht eingerechnet."
        }
        return text
    }

    // MARK: Knöpfe

    private var actions: some View {
        VStack(spacing: Metrics.Space.two) {
            Button("Fertig", action: close)
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("shopping.done.finish")
            Button(emptyLabel) { confirmingEmpty = true }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("shopping.done.empty")
        }
    }

    /// Nimmt die Artikel einzeln aus dem Korb, bis das Modell „alles entfernen“ anbietet (Integrationswunsch).
    private func emptyBasket(onlyDone: Bool) {
        for product in model.shoppingProducts where !onlyDone || summary.checkedIDs.contains(product.id) {
            model.removeFromShopping(product)
        }
        close()
    }
}
