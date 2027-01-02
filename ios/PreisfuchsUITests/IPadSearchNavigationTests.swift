import UIKit
import XCTest

final class IPadSearchNavigationTests: XCTestCase {
    @MainActor
    func testBasketFromActiveSearch() throws {
        let app = try searchForMilk()
        let add = app.buttons["product.basket.milk_15"].firstMatch
        guard add.waitForExistence(timeout: 10), scrollTo(add, in: app, swipes: 3) else {
            return XCTFail("Der Milch-Treffer fehlt.")
        }
        if add.value as? String != "Im Korb" { add.tap() }
        XCTAssertEqual(add.value as? String, "Im Korb")
        let basket = app.buttons["search.openBasket"]
        guard basket.waitForExistence(timeout: 5), basket.isHittable else {
            return XCTFail("Der Korb ist bei sichtbarem Suchergebnis nicht erreichbar.")
        }
        XCTAssertEqual(app.searchFields.firstMatch.value as? String, "milch")
        basket.tap()
        let summary = app.descendants(matching: .any)["list.plan.summary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["list.startShopping"].waitForExistence(timeout: 5))
        XCTAssertTrue(scrollTo(app.buttons["product.open.milk_15"].firstMatch, in: app, swipes: 4))
    }

    @MainActor
    func testCancelSearchRestoresTabs() throws {
        let app = try searchForMilk()
        let cancel = app.buttons["search.cancel"]
        guard cancel.waitForExistence(timeout: 5), cancel.isHittable else {
            return XCTFail("Die aktive iPad-Suche kann nicht beendet werden.")
        }
        cancel.tap()
        XCTAssertTrue(cancel.waitForNonExistence(timeout: 5))
        XCTAssertFalse(app.buttons["search.openBasket"].exists)
        let home = app.buttons["Start"].firstMatch
        guard home.waitForExistence(timeout: 5), home.isHittable else {
            return XCTFail("Nach dem Abbrechen fehlt die Tab-Leiste.")
        }
        home.tap()
        XCTAssertTrue(app.buttons["location.open"].waitForExistence(timeout: 10))
    }

    @MainActor
    private func searchForMilk() throws -> XCUIApplication {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Nur für den iPad-Simulator.")
        let app = launchApp(["--tab=Suche"])
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 20))
        focus(field)
        field.typeText("milch\n")
        XCTAssertTrue(app.buttons["product.open.milk_15"].firstMatch.waitForExistence(timeout: 10))
        return app
    }
}
