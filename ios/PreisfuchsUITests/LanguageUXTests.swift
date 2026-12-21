import XCTest

final class LanguageUXTests: XCTestCase {
    @MainActor
    func testLanguageSwitchAndRestartAsGuest() {
        let german = ["-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        let app = launchApp(german + ["--tab=Profil", "--reset-language",
                                     "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        let entry = app.buttons["profile.language"]
        XCTAssertTrue(scrollTo(entry, in: app))
        entry.tap()
        XCTAssertTrue(app.buttons["language.system"].isSelected)
        app.buttons["language.en"].tap()
        XCTAssertTrue(app.buttons["language.en"].isSelected)
        XCTAssertTrue(app.navigationBars["Language"].waitForExistence(timeout: 8))
        app.buttons["language.tr"].tap()
        XCTAssertTrue(app.buttons["language.tr"].isSelected)
        XCTAssertTrue(app.navigationBars["Dil"].waitForExistence(timeout: 8))
        app.terminate()

        let restarted = launchApp(german + ["--tab=Suche"])
        XCTAssertTrue(restarted.tabBars.buttons["Ara"].waitForExistence(timeout: 15))
        XCTAssertTrue(restarted.tabBars.buttons["Sepet"].exists)
        XCTAssertTrue(restarted.tabBars.buttons["Fırsatlar"].exists)
        XCTAssertTrue(restarted.searchFields["Gıda ürünü ara"].waitForExistence(timeout: 8))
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
}
