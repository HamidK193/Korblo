import XCTest

final class NavigationTests: XCTestCase {
    @MainActor
    func testFiveTabsSwitchAndListsShareOneTab() {
        let app = XCUIApplication()
        app.launchArguments = ["--demo-data"]
        app.launch()
        for title in ["Start", "Suche", "Angebote", "Liste", "Profil"] {
            let tab = app.tabBars.buttons[title]
            XCTAssertTrue(tab.waitForExistence(timeout: 5))
            tab.tap()
            XCTAssertTrue(tab.isSelected)
        }
        app.tabBars.buttons["Liste"].tap()
        XCTAssertTrue(app.segmentedControls.buttons["Einkauf"].exists)
        app.segmentedControls.buttons["Favoriten"].tap()
        XCTAssertTrue(app.segmentedControls.buttons["Favoriten"].isSelected)
    }

    @MainActor
    func testHomeLayoutAndScreenshot() {
        let app = XCUIApplication()
        app.launchArguments = ["--demo-data"]
        app.launch()
        XCTAssertTrue(app.textFields["Lebensmittel suchen"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Kategorien"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["Beobachtete Angebote"].exists)
        // Am Preis steht nur das Datum (AGENTS.md), kein „Stand:“.
        XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Stand:")).count, 0)
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = "S3-Start-Demo"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @MainActor
    func testProductOpensMarketSheetAndAddsToList() {
        let app = XCUIApplication()
        app.launchArguments = ["--demo-data"]
        app.launch()
        app.tabBars.buttons["Suche"].tap()
        let search = app.searchFields["Lebensmittel suchen"]
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("milch\n")
        let product = app.buttons["product.open.milk_15"]
        XCTAssertTrue(product.waitForExistence(timeout: 10))
        product.tap()
        let listAction = app.buttons["product.listAction"]
        XCTAssertTrue(listAction.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Preise je Markt"].exists)
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = "S5-Produkt-Sheet-Demo"
        attachment.lifetime = .keepAlways
        add(attachment)
        if listAction.label == "Von der Liste entfernen" { listAction.tap() }
        listAction.tap()
        app.buttons["product.close"].tap()
        app.tabBars.buttons["Liste"].tap()
        XCTAssertTrue(scrollToElement(app.buttons["product.open.milk_15"], in: app))
        app.terminate()
        app.launch()
        app.tabBars.buttons["Liste"].tap()
        XCTAssertTrue(scrollToElement(app.buttons["product.open.milk_15"], in: app))
    }

    /// The list tab shows shopping mode, progress and the store comparison above the items,
    /// so rows can start below the fold where SwiftUI has not rendered them yet.
    private func scrollToElement(_ element: XCUIElement, in app: XCUIApplication) -> Bool {
        if element.waitForExistence(timeout: 5) { return true }
        for _ in 0..<6 {
            app.swipeUp()
            if element.waitForExistence(timeout: 1) { return true }
        }
        return false
    }
}
