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

    @Test("Ein gespeicherter Wochenendkorb lässt sich nach einem abgeschlossenen Einkauf erneut kopieren")
    func reuseAfterShopping() async throws {
        let suite = "basket-copy-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let first = try #require(model.products.first)
        let second = try #require(model.products.dropFirst().first)
        let original = model.activeBasket.id
        model.renameBasket(original, to: "Wochenende")
        model.toggleShopping(first)
        model.setShoppingQuantity(3, for: first.id)
        model.shoppingProgress.setPlanChoice(.cheapestPerItem)
        model.shoppingProgress.toggle(first.id)
        model.createBasket(name: "Montag")
        let other = model.activeBasket.id
        model.toggleShopping(second)
        let savedPreview = try #require(model.basketPreviews.first { $0.id == original })
        #expect(model.basketPlan(savedPreview)?.usesLowestPrices == true)

        #expect(model.copyBasketForShopping(original))
        let firstCopy = model.activeBasket.id
        #expect(model.activeBasket.name == "Wochenende (Einkauf)")
        #expect(firstCopy != original && firstCopy != other)
        #expect(model.shoppingProgress.quantity(for: first.id) == 3)
        #expect(model.shoppingProgress.planChoice == .cheapestPerItem)
        #expect(!model.shoppingProgress.isChecked(first.id))
        model.shoppingProgress.toggle(first.id)
        model.removeFromShopping(first)
        #expect(model.shoppingProducts.isEmpty)

        let reopened = PriceListModel(environment: .demo, defaults: defaults)
        #expect(reopened.copyBasketForShopping(original))
        #expect(reopened.activeBasket.id != firstCopy)
        #expect(reopened.activeBasket.name == "Wochenende (Einkauf 2)")
        #expect(reopened.shoppingIDs == [first.id])
        #expect(reopened.shoppingProgress.quantity(for: first.id) == 3)
        #expect(reopened.shoppingProgress.planChoice == .cheapestPerItem)
        #expect(!reopened.shoppingProgress.isChecked(first.id))
        reopened.selectBasket(original)
        #expect(reopened.shoppingIDs == [first.id])
        #expect(reopened.shoppingProgress.isChecked(first.id))
        reopened.selectBasket(other)
        #expect(reopened.shoppingIDs == [second.id])
        #expect(reopened.shoppingProgress.planChoice == .auto)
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
