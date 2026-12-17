import Foundation
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Korb nach UX v3 (docs/UX_V3_EINFACH.md „Korb“): Die Ergebnis-Karte zeigt unter dem Plan höchstens zwei
/// Alternativen; ein Tipp wählt sie für den Korb.
@Suite("Korb nach UX v3")
struct KorbUXv3Tests {
    @Test("Höchstens zwei Alternativen, ohne die Märkte des Plans; vollständige vor lückenhaften")
    @MainActor
    func alternatives() async throws {
        let suite = "korb-uxv3-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        // Artikel mit Preisen in mehreren Ketten, damit es Alternativen gibt.
        let spread = model.products.filter { product in
            Set(product.prices.map(\.normalizedRetailer)).count >= 2
        }
        try #require(spread.count >= 3)
        for product in spread.prefix(3) { model.toggleShopping(product) }
        let plan = try #require(model.listPlan)

        let alternatives = ListAnswerCard.alternatives(plan)
        #expect(!alternatives.isEmpty)
        #expect(alternatives.count <= 2)
        let singles = alternatives.filter { $0.savingCents == nil }
        #expect(singles.allSatisfy { $0.storeIDs.count == 1 && !plan.storeIDs.contains($0.storeIDs[0]) })
        let expected = (plan.completeMarkets + plan.partialMarkets).map(\.id).filter { !plan.storeIDs.contains($0) }
        #expect(singles.map { $0.storeIDs[0] } == Array(expected.prefix(singles.count)))
        if plan.splitTip != nil {
            #expect(alternatives.first?.choice == .split)
        }

        // Ein Tipp auf die erste Einzel-Alternative macht sie zum Markt des Korbs.
        let pick = try #require(singles.first)
        model.shoppingProgress.setPlanChoice(pick.choice)
        let chosen = try #require(model.listPlan)
        #expect(chosen.storeIDs == pick.storeIDs)
        #expect(chosen.isChosen)
        #expect(ListAnswerCard.alternatives(chosen).allSatisfy { $0.storeIDs != pick.storeIDs })
    }
}
