import XCTest

final class LanguageUXTests: XCTestCase {
    @MainActor
    func testLanguageSwitchAndRestartAsGuest() {
        let german = ["-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        let app = launchApp(german + ["--tab=Profil", "--reset-language",
                                     "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        let searchTab = app.tabBars.buttons["Suche"]
        XCTAssertTrue(searchTab.waitForExistence(timeout: 20))
        searchTab.tap()
        let query = app.searchFields.firstMatch
        XCTAssertTrue(query.waitForExistence(timeout: 10))
        query.tap()
        query.typeText("milch\n")
        app.tabBars.buttons["Profil"].tap()
        let entry = app.buttons["profile.language"]
        XCTAssertTrue(scrollTo(entry, in: app))
        entry.tap()
        XCTAssertTrue(app.buttons["language.system"].isSelected)
        app.buttons["language.en"].tap()
        XCTAssertTrue(app.buttons["language.en"].isSelected)
        XCTAssertTrue(app.navigationBars["Language"].waitForExistence(timeout: 8))
        app.buttons["language.tr"].tap()
        XCTAssertTrue(app.buttons["language.tr"].isSelected)
        let turkishLanguageScreen = app.navigationBars["Dil"]
        XCTAssertTrue(turkishLanguageScreen.waitForExistence(timeout: 8))
        turkishLanguageScreen.buttons.firstMatch.tap()
        app.tabBars.buttons["Ara"].tap()
        XCTAssertTrue(query.waitForExistence(timeout: 8))
        XCTAssertEqual(query.value as? String, "milch")
        app.terminate()

        let restarted = launchApp(german + ["--tab=Suche"])
        XCTAssertTrue(restarted.tabBars.buttons["Ara"].waitForExistence(timeout: 15))
        XCTAssertTrue(restarted.tabBars.buttons["Sepet"].exists)
        XCTAssertTrue(restarted.tabBars.buttons["Fırsatlar"].exists)
        let restartedQuery = restarted.searchFields.firstMatch
        XCTAssertTrue(restartedQuery.waitForExistence(timeout: 8))
        XCTAssertEqual(restartedQuery.placeholderValue, "Gıda ürünü ara")
        restarted.terminate()
        _ = launchApp(german + ["--reset-language"])
    }

    @MainActor
    func testSystemUsesDeviceLanguageInIntroduction() {
        let app = launchApp(["-AppleLanguages", "(en)", "-AppleLocale", "en_GB", "--reset-language"], onboarding: true)
        XCTAssertTrue(app.staticTexts["Compare offers before you go"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.buttons["onboarding.skip"].isHittable)
        app.buttons["onboarding.skip"].tap()
        XCTAssertTrue(app.tabBars.buttons["Search"].waitForExistence(timeout: 8))
    }

    @MainActor
    func testPlusRemainsFreeAndPurchaseControlsStayOff() {
        let app = launchApp(["--tab=Profil", "-AppleLanguages", "(de)", "--reset-language"])
        let plus = app.buttons["profile.plus"]
        XCTAssertTrue(scrollTo(plus, in: app))
        plus.tap()
        XCTAssertTrue(app.descendants(matching: .any)["plus.openPhase"].firstMatch.waitForExistence(timeout: 8))
        XCTAssertFalse(app.buttons["plus.restore"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_monat"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_jahr"].exists)
    }
}
