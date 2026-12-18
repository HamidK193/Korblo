import Foundation
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Start nach UX v3 (docs/UX_V3_EINFACH.md): „Oft gekauft“ aus dem gezählten Verlauf auf dem Gerät, sonst Favoriten
/// und „Zuletzt angesehen“; die Korb-Karte nennt den Laden in einem Satz.
@Suite("Start nach UX v3")
struct HomeUXv3Tests {
    @Test("Oft gekauft: wiederkehrende Artikel vor Favoriten")
    @MainActor
    func frequentFromHistory() async throws {
        let suite = "home-uxv3-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let priced = model.products.filter { $0.hasCurrentPrice() }
        try #require(priced.count >= 3)
        let (first, second, favorite) = (priced[0], priced[1], priced[2])

        #expect(HomeStartRows(model: model).frequent.isEmpty)
        #expect(!HomeStartRows(model: model).personalizedOffers)

        model.toggleFavorite(favorite)
        #expect(HomeStartRows(model: model).frequent.map(\.id) == [favorite.id])

        model.toggleShopping(first)
        model.toggleShopping(second)
        #expect(HomeStartRows(model: model).frequent.map(\.id) == [favorite.id])
        model.toggleShopping(first)
        model.toggleShopping(first)
        let plan = try #require(model.listPlan)
        model.recordShoppingTrip(plan: plan, checkedIDs: [second.id])
        #expect(HomeStartRows(model: model).frequent.map(\.id) == [first.id, favorite.id])
        model.recordShoppingTrip(plan: plan, checkedIDs: [second.id])
        let rows = HomeStartRows(model: model)
        #expect(rows.frequent.map(\.id) == [second.id, first.id, favorite.id])
        #expect(rows.personalizedOffers)
        #expect(Set(model.purchaseHistory.history.chainTrips.keys) == Set(plan.storeIDs))

        // Der Zähler bleibt auf dem Gerät erhalten, auch wenn der Korb wieder leer ist.
        _ = model.clearShopping()
        let reopened = PriceListModel(environment: .demo, defaults: defaults)
        await reopened.loadIfNeeded()
        #expect(HomeStartRows(model: reopened).frequent.prefix(2).map(\.id) == [second.id, first.id])
    }

    @Test("Korb-Karte: Laden in einem Satz, ohne doppeltes „bei“")
    func storeLine() {
        #expect(HomeBasketCard.storeLine(headline: "Am günstigsten", stores: "Lidl") == "Am günstigsten bei Lidl")
        #expect(HomeBasketCard.storeLine(headline: "Die meisten Artikel bei", stores: "Aldi")
            == "Die meisten Artikel bei Aldi")
        #expect(HomeBasketCard.storeLine(headline: "Dein gewählter Markt", stores: "Rewe") == "Dein gewählter Markt: Rewe")
        #expect(HomeBasketCard.storeLine(headline: "Auf zwei Märkte aufgeteilt", stores: "Lidl + Rewe")
            == "Auf zwei Märkte aufgeteilt: Lidl + Rewe")
    }
}
