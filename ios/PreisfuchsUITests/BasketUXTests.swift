import XCTest

final class BasketUXTests: XCTestCase {
    @MainActor
    func testPriceModesAndShoppingGroups() {
        let app = launchApp(["--appearance=light"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Preisvergleich", in: app)

        // Demo: Es gibt keinen Laden für alle drei Artikel. Lidl hat Butter und Bananen, Aldi die Nudeln.
        addDemoProduct("butter", id: "butter_250", in: app)
        addDemoProduct("bananen", id: "bananas_1kg", in: app)
        addDemoProduct("nudeln", id: "pasta_500", in: app)
        basket.tap()
        let summary = app.descendants(matching: .any)["list.plan.summary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 8))
        XCTAssertTrue(summary.label.contains("4,07"), summary.label)
        XCTAssertTrue(summary.label.contains("Lidl + Aldi"), summary.label)
        attachScreenshot(of: app, named: "Korb-Preis-je-Artikel")

        app.buttons["list.plan.single"].tap()
        XCTAssertTrue(summary.label.contains("Teilsumme (2 von 3 Artikeln)"), summary.label)
        XCTAssertTrue(summary.label.contains("Kein Laden mit Preisen für alle Artikel"), summary.label)
        attachScreenshot(of: app, named: "Korb-Ein-Laden-Teilsumme")

        app.buttons["list.plan.cheapest"].tap()
        XCTAssertTrue(summary.label.contains("4,07"), summary.label)
        let start = app.buttons["list.startShopping"]
        XCTAssertTrue(scrollTo(start, in: app, swipes: 3))
        start.tap()
        let progress = app.staticTexts["shopping.progress"]
        XCTAssertTrue(progress.waitForExistence(timeout: 8))
        XCTAssertTrue(progress.label.contains("4,07"), progress.label)
        XCTAssertTrue(scrollTo(app.buttons["shopping.item.pasta_500"], in: app, swipes: 4))
        XCTAssertTrue(app.descendants(matching: .any)["shopping.store.aldi"].firstMatch.exists)
        attachScreenshot(of: app, named: "Einkaufsmodus-Preis-je-Artikel")
        app.buttons["shopping.close"].tap()
        XCTAssertTrue(scrollTo(app.buttons["product.open.bananas_1kg"], in: app, swipes: 5))
        attachScreenshot(of: app, named: "Korb-Produktzeilen")
    }

    @MainActor
    func testCardBasketActionAndProductDetailsAreSeparate() {
        let app = launchApp(["--appearance=light"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Kartentest", in: app)
        app.tabBars.buttons["Start"].tap()

        let addButton = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.basket.")).firstMatch
        XCTAssertTrue(scrollTo(addButton, in: app, swipes: 5))
        XCTAssertTrue(addButton.label.contains("in den Korb legen"))
        XCTAssertGreaterThanOrEqual(addButton.frame.height, 44)
        let id = String(addButton.identifier.dropFirst("product.basket.".count))
        attachScreenshot(of: app, named: "Karte-In-den-Korb")
        addButton.tap()

        let basketButton = app.buttons["product.basket.\(id)"].firstMatch
        XCTAssertTrue(scrollTo(basketButton, in: app, swipes: 3))
        XCTAssertEqual(basketButton.value as? String, "Im Korb")
        XCTAssertFalse(app.buttons["product.close"].exists)
        let product = app.buttons["product.open.\(id)"].firstMatch
        XCTAssertTrue(scrollTo(product, in: app, upwards: false, swipes: 3))
        product.tap()
        XCTAssertTrue(app.buttons["product.close"].waitForExistence(timeout: 8))
    }

    @MainActor
    func testNamedBasketsAndAppearance() {
        let app = launchApp(["--appearance=light"])
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        settle(3)
        fillBasket(in: app)
        attachScreenshot(of: app, named: "UX-v3-Start-hell")

        app.tabBars.buttons["Korb"].tap()
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(menu.waitForExistence(timeout: 10))
        attachScreenshot(of: app, named: "UX-v3-Korb-hell")
        menu.tap()
        let manage = app.buttons["list.menu.baskets"]
        XCTAssertTrue(manage.waitForExistence(timeout: 5))
        manage.tap()
        let create = app.buttons["basket.create"]
        XCTAssertTrue(create.waitForExistence(timeout: 5))
        create.tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText("Wochenende")
        app.alerts.buttons["Speichern"].tap()
        let weekend = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Wochenende")).firstMatch
        XCTAssertTrue(weekend.waitForExistence(timeout: 8))
        attachScreenshot(of: app, named: "UX-v3-Koerbe-hell")
        app.terminate()

        let dark = launchApp(["--appearance=dark"])
        XCTAssertTrue(dark.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        attachScreenshot(of: dark, named: "UX-v3-Start-dunkel")
        dark.tabBars.buttons["Korb"].tap()
        XCTAssertTrue(dark.staticTexts["basket.title"].waitForExistence(timeout: 5))
        XCTAssertEqual(dark.staticTexts["basket.title"].label, "Wochenende")
        attachScreenshot(of: dark, named: "UX-v3-Korb-dunkel")
        dark.tabBars.buttons["Suche"].tap()
        XCTAssertTrue(dark.searchFields.firstMatch.waitForExistence(timeout: 5))
        attachScreenshot(of: dark, named: "UX-v3-Suche-dunkel")
    }

    @MainActor
    func testCopyPreservesSavedBasketAfterShopping() {
        let app = launchApp(["--appearance=light"])
        let basketTab = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basketTab.waitForExistence(timeout: 20))
        basketTab.tap()
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(menu.waitForExistence(timeout: 8))
        openManagement(in: app)
        app.buttons["basket.create"].tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText("Montagskorb")
        app.alerts.buttons["Speichern"].tap()
        XCTAssertTrue(app.buttons["Montagskorb"].waitForExistence(timeout: 8))
        app.buttons["Schließen"].tap()

        openMilk(in: app)
        app.buttons["product.listAction"].tap()
        app.buttons["product.close"].tap()
        basketTab.tap()
        menu.tap()
        let copy = app.buttons["list.menu.copyForShopping"]
        XCTAssertTrue(copy.waitForExistence(timeout: 5))
        attachScreenshot(of: app, named: "UX-v3-Korb-fuer-Einkauf-kopieren")
        copy.tap()
        let title = app.staticTexts["basket.title"]
        XCTAssertEqual(title.label, "Montagskorb (Einkauf)")
        let buy = app.buttons["list.startShopping"]
        XCTAssertTrue(scrollTo(buy, in: app, swipes: 3))
        buy.tap()
        let milk = app.buttons["shopping.item.milk_15"]
        XCTAssertTrue(milk.waitForExistence(timeout: 8))
        XCTAssertEqual(milk.value as? String, "offen")
        milk.tap()
        app.buttons["shopping.done"].tap()
        XCTAssertTrue(app.buttons["shopping.done.empty"].waitForExistence(timeout: 8))
        app.buttons["shopping.done.empty"].tap()
        let remove = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@ AND NOT label BEGINSWITH %@",
                                                       "Artikel entfernen", "Nur")).firstMatch
        XCTAssertTrue(remove.waitForExistence(timeout: 5))
        remove.tap()
        XCTAssertTrue(app.buttons["basket.empty.findProducts"].waitForExistence(timeout: 8))

        openManagement(in: app)
        let saved = app.buttons["Montagskorb"]
        XCTAssertTrue(saved.waitForExistence(timeout: 8))
        saved.tap()
        XCTAssertTrue(title.waitForExistence(timeout: 8))
        XCTAssertEqual(title.label, "Montagskorb")
        XCTAssertTrue(scrollTo(app.buttons["product.open.milk_15"], in: app, swipes: 4))
        menu.tap()
        XCTAssertTrue(copy.waitForExistence(timeout: 5))
        copy.tap()
        XCTAssertEqual(title.label, "Montagskorb (Einkauf 2)")
        XCTAssertTrue(scrollTo(app.buttons["product.open.milk_15"], in: app, swipes: 4))
        attachScreenshot(of: app, named: "UX-v3-Montagskorb-erneut-kopiert")
    }

    @MainActor
    private func openManagement(in app: XCUIApplication) {
        app.buttons["list.menu"].tap()
        let manage = app.buttons["list.menu.baskets"]
        XCTAssertTrue(manage.waitForExistence(timeout: 5))
        manage.tap()
        XCTAssertTrue(app.buttons["basket.create"].waitForExistence(timeout: 5))
    }

    @MainActor
    private func createBasket(_ title: String, in app: XCUIApplication) {
        openManagement(in: app)
        app.buttons["basket.create"].tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText(title)
        app.alerts.buttons["Speichern"].tap()
        XCTAssertTrue(app.buttons[title].waitForExistence(timeout: 8))
        app.buttons["Schließen"].tap()
    }

    @MainActor
    private func addDemoProduct(_ query: String, id: String, in app: XCUIApplication) {
        app.tabBars.buttons["Suche"].tap()
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 8))
        focus(field)
        if let value = field.value as? String, value != field.placeholderValue {
            field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: value.count))
        }
        field.typeText(query + "\n")
        let add = app.buttons["product.basket.\(id)"].firstMatch
        XCTAssertTrue(add.waitForExistence(timeout: 8))
        XCTAssertTrue(scrollTo(add, in: app, swipes: 3))
        add.tap()
        XCTAssertEqual(add.value as? String, "Im Korb")
    }

}
