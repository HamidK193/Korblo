import XCTest

final class PaywallFixtureUITests: XCTestCase {
    @MainActor
    func testOfferSelectionShowsPriceAndTrialWithRestoreFeedback() {
        let app = launchApp(["--tab=Profil", "--appearance=light", "--reset-language", "--plus-paywall-fixture=offers"])
        openFixturePaywall(in: app)
        let annual = app.buttons["plus.plan.plus_jahr"]
        let monthly = app.buttons["plus.plan.plus_monat"]
        let trial = app.buttons["plus.buy.plus_jahr"]
        let subscribe = app.buttons["plus.buy.plus_monat"]
        XCTAssertTrue(annual.waitForExistence(timeout: 12))
        XCTAssertTrue(annual.isSelected)
        XCTAssertTrue(annual.label.contains("9,99"), annual.label)
        XCTAssertTrue(monthly.label.contains("0,99"), monthly.label)
        XCTAssertEqual(trial.label, "14 Tage kostenlos testen")
        attachScreenshot(of: app, named: "Plus-Tarife-Jahr")
        monthly.tap()
        XCTAssertTrue(monthly.isSelected)
        XCTAssertFalse(trial.exists)
        XCTAssertEqual(subscribe.label, "Plus abonnieren")
        let storeError = app.staticTexts["Der App Store ist gerade nicht verfügbar. Versuche es erneut."]
        XCTAssertFalse(storeError.exists)
        attachScreenshot(of: app, named: "Plus-Tarife-Monat")

        let restore = app.buttons["plus.restore"]
        guard scrollTo(restore, in: app) else { return XCTFail("Wiederherstellen fehlt.") }
        restore.tap()
        XCTAssertTrue(storeError.waitForExistence(timeout: 10))
        XCTAssertTrue(subscribe.exists)
        let retry = app.buttons["Plus erneut laden"]
        guard scrollTo(retry, in: app, upwards: false) else { return XCTFail("Erneutes Laden fehlt.") }
        retry.tap()
        XCTAssertTrue(subscribe.exists)
        let later = app.buttons["plus.later"]
        guard scrollTo(later, in: app) else { return XCTFail("Vielleicht später fehlt.") }
        later.tap()
        XCTAssertTrue(app.buttons["profile.plus"].waitForExistence(timeout: 10))
    }

    @MainActor
    func testPausedSalesKeepBenefitsAndRestoreInDarkMode() {
        let app = launchApp(["--tab=Profil", "--appearance=dark", "--reset-language", "--plus-paywall-fixture=paused",
                             "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        openFixturePaywall(in: app)
        let paused = app.staticTexts["Neue Plus-Abos sind gerade pausiert."]
        XCTAssertTrue(paused.waitForExistence(timeout: 12))
        XCTAssertTrue(app.staticTexts["Bis zu drei Gruppen"].exists)
        attachScreenshot(of: app, named: "Plus-Verkaufspause-dunkel-grosse-Schrift")
        XCTAssertFalse(app.buttons["plus.plan.plus_jahr"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_jahr"].exists)
        XCTAssertTrue(scrollTo(app.buttons["plus.restore"], in: app))
    }

    @MainActor
    func testMonthlyTrialIsVisibleWhileAnnualWithoutTrialIsSelected() {
        let app = launchApp(["--tab=Profil", "--appearance=dark", "--reset-language", "--plus-paywall-fixture=monthly-trial",
                             "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        openFixturePaywall(in: app)
        let annual = app.buttons["plus.plan.plus_jahr"]
        let monthly = app.buttons["plus.plan.plus_monat"]
        XCTAssertTrue(annual.waitForExistence(timeout: 12))
        XCTAssertTrue(annual.isSelected)
        XCTAssertFalse(annual.label.contains("14 Tage"))
        XCTAssertTrue(monthly.label.contains("14 Tage gratis"), monthly.label)
        XCTAssertEqual(app.buttons["plus.buy.plus_jahr"].label, "Plus abonnieren")
        guard scrollTo(monthly, in: app) else { return XCTFail("Der Monatstarif fehlt.") }
        attachScreenshot(of: app, named: "Plus-Monatsprobe-dunkel-grosse-Schrift")
        monthly.tap()
        XCTAssertTrue(monthly.isSelected)
        XCTAssertEqual(app.buttons["plus.buy.plus_monat"].label, "14 Tage kostenlos testen")
    }

    @MainActor
    private func openFixturePaywall(in app: XCUIApplication) {
        let entry = app.buttons["profile.plus"]
        guard scrollTo(entry, in: app) else { return XCTFail("Der Plus-Einstieg fehlt.") }
        entry.tap()
        XCTAssertTrue(app.staticTexts["plus.title"].waitForExistence(timeout: 10))
    }
}
