import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@MainActor
struct SavedBasketTests {
    @Test("Der bisherige Korb behält Artikel, Menge, Haken und Favorit; Wechsel und Neustart erhalten beide Körbe")
    func migrationAndSwitching() async throws {
        let suite = "baskets-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let product = GroceryProduct(id: "milk_15", name: "Milch", category: "Kühlregal",
                                     packageSize: "1 l", symbolName: "cart", prices: [])
        let previous = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        previous.setQuantity(3, for: product.id)
        previous.toggle(product.id)
        previous.setPlanChoice(.store("lidl"))
        try LocalSelectionStore(defaults: defaults, namespace: "demo").save(
            LocalSelections(shopping: [product], favorites: [product])
        )

        let model = PriceListModel(environment: .demo, defaults: defaults)
        let oldID = model.activeBasket.id
        #expect(model.shoppingProducts == [product])
        #expect(model.shoppingProgress.quantity(for: product.id) == 3)
        #expect(model.shoppingProgress.isChecked(product.id))
        #expect(model.shoppingProgress.planChoice == .store("lidl"))
        model.renameBasket(oldID, to: "Werktag")
        model.createBasket(name: "Wochenende")
        #expect(model.shoppingProducts.isEmpty)
        #expect(model.favoriteProducts == [product])
        model.toggleShopping(product)
        #expect(model.shoppingProgress.quantity(for: product.id) == 1)
        #expect(!model.shoppingProgress.isChecked(product.id))

        let restarted = PriceListModel(environment: .demo, defaults: defaults)
        #expect(restarted.activeBasket.name == "Wochenende")
        restarted.selectBasket(oldID)
        #expect(restarted.activeBasket.name == "Werktag")
        #expect(restarted.shoppingProgress.quantity(for: product.id) == 3)
        #expect(restarted.shoppingProgress.isChecked(product.id))
    }

    @Test("Geräteänderungen und Serveränderungen an verschiedenen Artikeln gehen zusammen ein")
    func merge() {
        let plain = BasketLine(quantity: 1, checked: false)
        let checked = BasketLine(quantity: 1, checked: true)
        let more = BasketLine(quantity: 2, checked: false)
        let result = BasketLine.merge(base: ["milk_15": plain, "water_15l": plain],
                                      local: ["milk_15": more],
                                      remote: ["milk_15": plain, "water_15l": plain, "butter_250": checked])
        #expect(result == ["milk_15": more, "butter_250": checked])
    }
}
