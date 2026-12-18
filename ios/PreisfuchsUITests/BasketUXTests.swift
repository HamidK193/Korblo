import XCTest

final class BasketUXTests: XCTestCase {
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

}
