import XCTest

final class PaywallUITests: XCTestCase {
    @MainActor
    func testGuestSeesBenefitsWithoutPurchaseControls() {
        let app = launchApp(["--tab=Profil", "--appearance=light"])
        openPaywall(in: app)
        XCTAssertTrue(app.buttons["plus.close"].isHittable)
        XCTAssertTrue(app.staticTexts["Bis zu drei Gruppen"].isHittable)
        XCTAssertFalse(app.buttons["plus.buy.plus_monat"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_jahr"].exists)
        XCTAssertFalse(app.buttons["plus.restore"].exists)
        attachScreenshot(of: app, named: "Plus-Gast")
    }

    @MainActor
    func testGuestCanCompareAndCloseAtLargeText() {
        let app = launchApp(["--tab=Profil", "--appearance=dark",
                             "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        openPaywall(in: app)
        attachScreenshot(of: app, named: "Plus-Gast-dunkel-grosse-Schrift")
        let disclosure = app.buttons.matching(NSPredicate(format: "identifier == %@ OR label == %@",
                                                           "plus.compare", "Alle Vorteile vergleichen")).firstMatch
        guard scrollTo(disclosure, in: app) else { return XCTFail("Der Leistungsvergleich fehlt.") }
        disclosure.tap()
        let row = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "Live geteilte Körbe")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 8))
        let close = app.buttons["plus.close"]
        guard scrollTo(close, in: app, upwards: false) else { return XCTFail("Schließen ist nicht erreichbar.") }
        close.tap()
        XCTAssertTrue(app.buttons["profile.plus"].waitForExistence(timeout: 10))
    }

    @MainActor
    func openPaywall(in app: XCUIApplication) {
        let entry = app.buttons["profile.plus"]
        guard scrollTo(entry, in: app) else { return XCTFail("Der Plus-Einstieg fehlt.") }
        entry.tap()
        XCTAssertTrue(app.staticTexts["plus.title"].waitForExistence(timeout: 10))
    }
}
