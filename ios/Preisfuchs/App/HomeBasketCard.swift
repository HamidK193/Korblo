import PreisfuchsDomain
import SwiftUI

/// „Dein Korb“ oben auf Start (docs/UX_V3_EINFACH.md): mit Artikeln die Zahl, der günstigste Laden mit Summe und der
/// Hauptknopf „Einkaufen“ (öffnet den Einkaufsmodus im Korb); ohne Artikel eine Zeile mit einem Knopf zur Suche.
/// Ein Tipp auf die Karte öffnet den Korb. Die Summe ist eine Schätzung aus Beobachtungen („ca.“), das Datum
/// steht klein dabei (AGENTS.md).
struct HomeBasketCard: View {
    let model: PriceListModel
    @Environment(\.appLanguage) private var language

    var body: some View {
        VStack(spacing: Metrics.Space.two) {
            if let plan = model.listPlan {
                filled(plan)
            } else if model.basketPreviews.isEmpty {
                empty
            }
            ForEach(model.basketPreviews) { basket in
                savedBasketCard(basket)
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("home.basket")
    }

    // MARK: Korb mit Artikeln

    private func filled(_ plan: ListPlan) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            Button { model.selectedTab = .list } label: { summary(plan) }
                .buttonStyle(.plain)
                .accessibilityHint("Öffnet den Korb")
                .accessibilityIdentifier("home.basket.open")
            // Gemeinsamer Korb: „Gemeinsam mit Anna“ mit Initialen (docs/UX_V3_EINFACH.md, Punkt 4).
            SharedWithLine(names: model.partners(of: model.activeBasket).map(\.displayName))
            if model.canEditActiveBasket {
                Button {
                    model.requestsShoppingMode = true
                    model.selectedTab = .list
                } label: {
                    Label("Einkaufen", systemImage: "cart")
                }
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("home.basket.shop")
            }
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloSurface(radius: Metrics.Radius.xl, fill: AppColors.butter)
    }

    /// „Dein Korb · 4 Artikel“, darunter Laden und Summe („Am günstigsten bei Lidl“, „ca. 23,40 €“).
    private func summary(_ plan: ListPlan) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text("\(model.activeBasket.name == Wording.basket ? language.text("Dein Korb") : model.activeBasket.name) · \(language.itemCount(plan.items.count))")
                .korbloText(.label)
                .foregroundStyle(AppColors.ink)
            if plan.storeIDs.isEmpty {
                Text("Noch keine Preise für deine Artikel")
                    .korbloText(.body)
                    .foregroundStyle(AppColors.ink)
            } else {
                HStack(alignment: .center, spacing: Metrics.Space.three) {
                    if plan.storeIDs.count == 1, let storeID = plan.storeIDs.first {
                        StoreBadge(retailer: storeID, size: 36)
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        Text(localizedStoreLine(plan))
                            .korbloText(16, .heavy, relativeTo: .headline)
                            .foregroundStyle(AppColors.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        // Bei Lücken ehrlich „Teilsumme (2 von 6 Artikeln)“, sonst wirkt die Summe zu klein.
                        if let label = language.partialTotal(plan) {
                            Text(label)
                                .korbloText(12, .bold, relativeTo: .caption)
                                .foregroundStyle(AppColors.inkSecondary)
                        }
                        if let date = plan.items.compactMap({ $0.observation?.observedAt }).min() {
                            ObservedDate(date: date)
                        }
                    }
                    Spacer(minLength: 0)
                    HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.one) {
                        Text("ca.")
                            .korbloText(13, .bold, relativeTo: .footnote)
                            .foregroundStyle(AppColors.inkSecondary)
                        Text(PriceFormatting.euro(plan.total))
                            .korbloDisplay(24, bold: true)
                            .foregroundStyle(AppColors.ink)
                    }
                    .fixedSize()
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }

    /// „Am günstigsten bei Lidl“, „Die meisten Artikel bei Lidl“, „Dein gewählter Markt: Lidl“ oder die
    /// aufgeteilten Märkte („Auf zwei Märkte aufgeteilt: Lidl + Rewe“).
    static func storeLine(_ plan: ListPlan) -> String {
        storeLine(headline: plan.headline, stores: plan.storeNames)
    }

    nonisolated static func storeLine(headline: String, stores: String) -> String {
        if headline.hasSuffix(" bei") { return "\(headline) \(stores)" }
        if headline == "Am günstigsten" { return "\(headline) bei \(stores)" }
        return "\(headline): \(stores)"
    }

    private func localizedStoreLine(_ plan: ListPlan) -> String {
        switch plan.headline {
        case "Am günstigsten":
            language.text("Am günstigsten bei %@", fallback: "Am günstigsten bei %@", plan.storeNames)
        case "Die meisten Artikel bei":
            language.text("Die meisten Artikel bei %@", fallback: "Die meisten Artikel bei %@", plan.storeNames)
        default: "\(language.planHeadline(plan)): \(plan.storeNames)"
        }
    }

    private func savedBasketCard(_ basket: SavedBasket) -> some View {
        let plan = model.basketPlan(basket)
        return Button {
            model.selectBasket(basket.id)
            model.selectedTab = .list
        } label: {
            HStack(spacing: Metrics.Space.two) {
                VStack(alignment: .leading, spacing: Metrics.Space.one) {
                    Text(basket.name).korbloText(.label).foregroundStyle(AppColors.ink)
                    if let plan, !plan.storeIDs.isEmpty {
                        Text("\(localizedStoreLine(plan)) · \(language.partialTotal(plan) ?? language.text("ca.")) \(PriceFormatting.euro(plan.total))")
                            .korbloText(12, .semibold, relativeTo: .caption)
                            .foregroundStyle(AppColors.inkSecondary)
                    } else {
                        Text("Noch keine Preise für deine Artikel")
                            .korbloText(12, relativeTo: .caption).foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                if let date = plan?.items.compactMap({ $0.observation?.observedAt }).min() {
                    ObservedDate(date: date)
                }
                Image(systemName: "chevron.right").foregroundStyle(AppColors.chevron).accessibilityHidden(true)
            }
            .multilineTextAlignment(.leading)
            .padding(Metrics.Inset.compact)
            .frame(minHeight: Metrics.touch)
            .korbloSurface()
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("home.savedBasket.\(basket.id)")
    }

    // MARK: Leerer Korb

    private var empty: some View {
        HStack(spacing: Metrics.Space.three) {
            Image(systemName: "basket")
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(AppColors.ink)
                .accessibilityHidden(true)
            Text("Lege deinen ersten Korb an")
                .korbloText(.label)
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: Metrics.Space.two)
            Button(LocalizedStringKey(Wording.findProducts)) { model.selectedTab = .search }
                .buttonStyle(.korbloPrimaryCompact)
                .accessibilityIdentifier("home.basket.start")
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloSurface(radius: Metrics.Radius.xl)
    }
}
