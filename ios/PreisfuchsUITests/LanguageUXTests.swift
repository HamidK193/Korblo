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
        XCTAssertEqual(restartedQuery.placeholderValue, "Ürün veya marka ara")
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
    func testGuestPlusHidesExpiredFreePhaseAndPurchaseControls() {
        let app = launchApp(["--tab=Profil", "-AppleLanguages", "(de)", "--reset-language"])
        let plus = app.buttons["profile.plus"]
        XCTAssertTrue(scrollTo(plus, in: app))
        plus.tap()
        XCTAssertTrue(app.staticTexts["plus.title"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.buttons["plus.close"].isHittable)
        XCTAssertFalse(app.descendants(matching: .any)["plus.openPhase"].firstMatch.exists)
        XCTAssertFalse(app.buttons["plus.restore"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_monat"].exists)
        XCTAssertFalse(app.buttons["plus.buy.plus_jahr"].exists)
    }

    @MainActor
    func testEnglishReceiptCaptureShowsAccessAndDemoStates() {
        let app = launchApp(["--tab=Profil", "-AppleLanguages", "(en)", "--reset-language"])
        XCTAssertTrue(app.tabBars.buttons["Profile"].waitForExistence(timeout: 20))
        let receipt = app.buttons["receipt.open"]
        guard scrollTo(receipt, in: app) else { return XCTFail("Receipt entry is missing") }
        XCTAssertTrue(receipt.label.contains("Scan receipt"), receipt.label)
        receipt.tap()
        XCTAssertTrue(app.navigationBars["Scan receipt"].waitForExistence(timeout: 8))
        XCTAssertEqual(app.staticTexts["receipt.accountRequired"].label,
                       "Sign in with Apple, Google or email to send receipts.")
        XCTAssertEqual(app.staticTexts["receipt.unavailable"].label, "Receipt scanning is unavailable in demo mode.")
        XCTAssertTrue(app.buttons["receipt.library"].exists)
    }

    @MainActor
    func testTurkishProductPriceAlertLocalizesFormAndInvalidPrice() {
        let app = launchApp(["--tab=Suche", "-AppleLanguages", "(tr)", "--reset-language"])
        openMilk(in: app, searchTabLabel: "Ara")
        XCTAssertTrue(app.staticTexts["Markete göre fiyatlar"].exists)
        let alarm = app.buttons["product.alarm.section"]
        guard scrollTo(alarm, in: app) else { return XCTFail("Price alert disclosure is missing") }
        XCTAssertTrue(alarm.label.contains("Fiyat alarmı oluştur"), alarm.label)
        alarm.tap()
        let target = app.textFields["product.alarm.target"]
        guard scrollTo(target, in: app) else { return XCTFail("Target price field is missing") }
        XCTAssertEqual(target.label, "Avro cinsinden hedef fiyat")
        let save = app.buttons["product.alarm.save"]
        guard scrollTo(save, in: app) else { return XCTFail("Save price alert button is missing") }
        XCTAssertEqual(save.label, "Fiyat alarmını kaydet")
        save.tap()
        let message = app.staticTexts["product.alarm.message"]
        XCTAssertTrue(message.waitForExistence(timeout: 8))
        XCTAssertEqual(message.label, "0 avrodan büyük, 200 avrodan küçük ve en fazla iki ondalık basamaklı bir hedef fiyat gir.")
    }
}
