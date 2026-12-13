import Foundation
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Lokaler Einkaufsfortschritt")
struct ShoppingProgressStoreTests {
    @Test("Abhaken erhält die Liste; Entfernen und erneutes Hinzufügen startet offen")
    @MainActor
    func modelKeepsCheckedArticlesUntilExplicitRemoval() async throws {
        let suite = "shopping-model-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let product = try #require(model.products.first)
        model.toggleShopping(product)
        model.shoppingProgress.setQuantity(3, for: product.id)
        model.shoppingProgress.toggle(product.id)
        #expect(model.shoppingIDs.contains(product.id))
        #expect(model.shoppingProgress.isChecked(product.id))
        model.toggleShopping(product)
        model.toggleShopping(product)
        #expect(model.shoppingIDs.contains(product.id))
        #expect(!model.shoppingProgress.isChecked(product.id))
        #expect(model.shoppingProgress.quantity(for: product.id) == 1)
    }

    @Test("Entfernen ist idempotent: Ein zweites Entfernen aus einem offenen Blatt holt den Artikel nicht zurück")
    @MainActor
    func removeTwiceKeepsArticleRemoved() async throws {
        let suite = "shopping-remove-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let product = try #require(model.products.first)
        model.toggleShopping(product)
        model.setShoppingQuantity(4, for: product.id)
        #expect(model.shoppingProgress.quantity(for: product.id) == 4)

        // Produkt-Blatt entfernt, danach tippt man im noch offenen Listen-Blatt erneut „entfernen“.
        model.removeFromShopping(product)
        model.removeFromShopping(product)
        #expect(!model.shoppingIDs.contains(product.id))
        #expect(model.shoppingProducts.isEmpty)
        #expect(PriceListModel(environment: .demo, defaults: defaults).shoppingProducts.isEmpty)

        // Der Mengen-Stepper eines entfernten Artikels speichert keine Menge mehr.
        model.setShoppingQuantity(7, for: product.id)
        #expect(model.shoppingProgress.quantities[product.id] == nil)
        #expect(model.shoppingProgress.quantity(for: product.id) == 1)
    }

    @Test("Korb leeren ohne Rückfrage; „Rückgängig“ holt Artikel, Mengen und Haken zurück, auch nach Neustart")
    @MainActor
    func clearAndRestoreBasket() async throws {
        let suite = "shopping-clear-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let first = try #require(model.products.first)
        let second = try #require(model.products.dropFirst().first)
        model.toggleShopping(first)
        model.toggleShopping(second)
        model.toggleFavorite(first)
        model.setShoppingQuantity(3, for: first.id)
        model.shoppingProgress.toggle(second.id)

        let cleared = try #require(model.clearShopping())
        #expect(cleared.count == 2)
        #expect(model.shoppingIDs.isEmpty)
        #expect(model.listPlan == nil)
        #expect(model.favoriteIDs.contains(first.id))
        #expect(model.shoppingProgress.quantities.isEmpty)
        #expect(!model.shoppingProgress.isChecked(second.id))
        #expect(PriceListModel(environment: .demo, defaults: defaults).shoppingProducts.isEmpty)
        #expect(model.clearShopping()?.count == nil)

        model.restoreShopping(cleared)
        #expect(model.shoppingIDs == [first.id, second.id])
        #expect(model.shoppingProgress.quantity(for: first.id) == 3)
        #expect(model.shoppingProgress.isChecked(second.id))
        let restarted = PriceListModel(environment: .demo, defaults: defaults)
        #expect(Set(restarted.shoppingProducts.map(\.id)) == [first.id, second.id])
        #expect(restarted.shoppingProgress.quantity(for: first.id) == 3)

        // Zweimal „Rückgängig“ ändert nichts mehr.
        model.restoreShopping(cleared)
        #expect(model.shoppingIDs.count == 2)
    }

    @Test("Rückgängig nach dem Leeren lässt neu hineingelegte Artikel mit ihrer Menge stehen")
    @MainActor
    func restoreKeepsNewlyAddedArticles() async throws {
        let suite = "shopping-clear-new-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let first = try #require(model.products.first)
        let second = try #require(model.products.dropFirst().first)
        model.toggleShopping(first)
        model.toggleShopping(second)
        model.setShoppingQuantity(2, for: first.id)
        model.setShoppingQuantity(5, for: second.id)

        let cleared = try #require(model.clearShopping())
        model.toggleShopping(second)
        model.setShoppingQuantity(7, for: second.id)
        model.restoreShopping(cleared)
        #expect(model.shoppingIDs == [first.id, second.id])
        #expect(model.shoppingProgress.quantity(for: first.id) == 2)
        #expect(model.shoppingProgress.quantity(for: second.id) == 7)
    }

    @Test("Neustart erhält Haken und Packungsmengen")
    @MainActor
    func restoresProgressAfterRestart() throws {
        let suite = "shopping-restart-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        store.toggle("milk")
        store.setQuantity(3, for: "milk")
        store.setQuantity(2, for: "bread")

        let restartedDefaults = try #require(UserDefaults(suiteName: suite))
        let restarted = ShoppingProgressStore(defaults: restartedDefaults, namespace: "demo")
        #expect(restarted.isChecked("milk"))
        #expect(!restarted.isChecked("bread"))
        #expect(restarted.quantity(for: "milk") == 3)
        #expect(restarted.quantity(for: "bread") == 2)
        #expect(restarted.quantity(for: "unknown") == 1)
        #expect(restarted.message == nil)
    }

    @Test("Menge bleibt zwischen einer und 99 Packungen", arguments: [(-3, 1), (0, 1), (1, 1), (42, 42), (99, 99), (100, 99)])
    @MainActor
    func boundsQuantity(input: Int, expected: Int) throws {
        let suite = "shopping-quantity-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        store.setQuantity(input, for: "milk")
        #expect(store.quantity(for: "milk") == expected)
        #expect(ShoppingProgressStore(defaults: defaults, namespace: "demo").quantity(for: "milk") == expected)
    }

    @Test("Demo und Preisbeobachtungen speichern unabhängig")
    @MainActor
    func namespacesAreIsolated() throws {
        let suite = "shopping-namespaces-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let demo = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        demo.toggle("milk")
        demo.setQuantity(4, for: "milk")
        let observations = ShoppingProgressStore(defaults: defaults, namespace: "observations")
        #expect(!observations.isChecked("milk"))
        #expect(observations.quantity(for: "milk") == 1)
        observations.setQuantity(2, for: "milk")
        observations.toggle("bread")

        let demoAfterRestart = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        let observationsAfterRestart = ShoppingProgressStore(defaults: defaults, namespace: "observations")
        #expect(demoAfterRestart.isChecked("milk"))
        #expect(!demoAfterRestart.isChecked("bread"))
        #expect(demoAfterRestart.quantity(for: "milk") == 4)
        #expect(!observationsAfterRestart.isChecked("milk"))
        #expect(observationsAfterRestart.isChecked("bread"))
        #expect(observationsAfterRestart.quantity(for: "milk") == 2)
    }

    @Test("Zweimal abhaken öffnet den Artikel wieder und erhält seine Menge")
    @MainActor
    func toggleRetainsQuantity() throws {
        let suite = "shopping-toggle-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        store.setQuantity(5, for: "milk")
        store.toggle("milk")
        #expect(store.isChecked("milk"))
        store.toggle("milk")
        let restarted = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        #expect(!restarted.isChecked("milk"))
        #expect(restarted.quantity(for: "milk") == 5)
    }

    @Test("Haken zurücksetzen erhält alle Mengen")
    @MainActor
    func resetChecksRetainsQuantities() throws {
        let suite = "shopping-reset-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        store.toggle("milk")
        store.toggle("bread")
        store.setQuantity(3, for: "milk")
        store.setQuantity(2, for: "bread")
        store.resetChecks()

        let restarted = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        #expect(!restarted.isChecked("milk"))
        #expect(!restarted.isChecked("bread"))
        #expect(restarted.quantity(for: "milk") == 3)
        #expect(restarted.quantity(for: "bread") == 2)
    }

    @Test("Entfernen löscht Haken und Menge nur des gewählten Artikels")
    @MainActor
    func removalIsScopedToOneArticle() throws {
        let suite = "shopping-remove-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        store.toggle("milk")
        store.toggle("bread")
        store.setQuantity(3, for: "milk")
        store.setQuantity(2, for: "bread")
        store.remove("milk")
        store.remove("unknown")

        let restarted = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        #expect(!restarted.isChecked("milk"))
        #expect(restarted.quantity(for: "milk") == 1)
        #expect(restarted.quantities["milk"] == nil)
        #expect(restarted.isChecked("bread"))
        #expect(restarted.quantity(for: "bread") == 2)
    }

    @Test("Marktwahl der Liste bleibt nach Neustart; ältere Daten ohne Wahl gelten als automatisch")
    @MainActor
    func restoresPlanChoice() throws {
        let suite = "shopping-plan-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set(Data(#"{"checkedIDs":["milk"],"quantities":{"milk":2}}"#.utf8), forKey: "korbwert.shoppingProgress.demo")
        let store = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        #expect(store.message == nil)
        #expect(store.planChoice == ListPlanChoice.auto)
        #expect(store.quantity(for: "milk") == 2)
        store.setPlanChoice(.store("lidl"))
        #expect(ShoppingProgressStore(defaults: defaults, namespace: "demo").planChoice == ListPlanChoice.store("lidl"))
        store.setPlanChoice(.split)
        #expect(ShoppingProgressStore(defaults: defaults, namespace: "demo").planChoice == ListPlanChoice.split)
        store.setPlanChoice(.auto)
        let restarted = ShoppingProgressStore(defaults: defaults, namespace: "demo")
        #expect(restarted.planChoice == ListPlanChoice.auto)
        #expect(restarted.isChecked("milk"))
    }
}
