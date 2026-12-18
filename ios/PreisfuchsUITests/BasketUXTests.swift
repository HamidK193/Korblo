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
}
