import XCTest

/// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md): Hinweis-Karte ab 3 Artikeln, Knopf „Teilen“ im
/// Korb-Kopf mit dem Blatt „Korb teilen“ und die neue Folie der Einführung, jeweils hell und dunkel.
/// Die Beispieldaten haben kein Konto; Gruppen selbst prüfen die Unit-Tests mit gemockten Diensten.
final class ShareTogetherTests: XCTestCase {
    @MainActor
    func testShareHintAndSheetLight() { shareHintAndSheet(appearance: "light") }

    @MainActor
    func testShareHintAndSheetDark() { shareHintAndSheet(appearance: "dark") }

    @MainActor
    func testOnboardingSlideLight() { onboardingSlide(appearance: "light") }

    @MainActor
    func testOnboardingSlideDark() { onboardingSlide(appearance: "dark") }

    @MainActor
    private func shareHintAndSheet(appearance: String) {
        let app = launchApp(["--appearance=\(appearance)", "--reset-share-hint"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Teilen \(appearance)", in: app)
        let share = app.buttons["list.share"]
        XCTAssertTrue(share.waitForExistence(timeout: 5))
        XCTAssertTrue(share.label.contains("teilen"), share.label)

        addDemoProduct("butter", id: "butter_250", in: app)
        addDemoProduct("bananen", id: "bananas_1kg", in: app)
        let hint = app.descendants(matching: .any)["list.shareHint"].firstMatch
        basket.tap()
        // Bei 2 Artikeln noch keine Karte.
        XCTAssertTrue(app.descendants(matching: .any)["list.plan.summary"].firstMatch.waitForExistence(timeout: 8))
        XCTAssertFalse(hint.exists)
        addDemoProduct("nudeln", id: "pasta_500", in: app)
        basket.tap()
        XCTAssertTrue(hint.waitForExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["Zusammen einkaufen?"].exists)
        XCTAssertTrue(app.buttons["list.shareHint.invite"].exists)
        settle()
        attachScreenshot(of: app, named: "Korb-Hinweis-Teilen-\(appearance)")

        // Der „…“-Eintrag „Korb teilen“ entfällt.
        app.buttons["list.menu"].tap()
        XCTAssertTrue(app.buttons["list.menu.baskets"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.buttons.matching(NSPredicate(format: "label == %@", "Korb teilen")).count, 1)
        app.buttons["list.menu.baskets"].tap()
        XCTAssertTrue(app.navigationBars.buttons["Schließen"].waitForExistence(timeout: 5))
        app.navigationBars.buttons["Schließen"].tap()

        share.tap()
        let together = app.buttons["share.together"]
        XCTAssertTrue(together.waitForExistence(timeout: 8))
        XCTAssertTrue(together.label.contains("Gemeinsam bearbeiten"), together.label)
        let copy = app.buttons["share.copy"].firstMatch
        XCTAssertTrue(copy.exists)
        XCTAssertTrue(copy.label.contains("Als Kopie senden"), copy.label)
        XCTAssertTrue(app.staticTexts["Spätere Änderungen kommen nicht an."].exists)
        settle()
        attachScreenshot(of: app, named: "Korb-teilen-Blatt-\(appearance)")
        app.navigationBars.buttons["Schließen"].tap()

        // „Schließen“ blendet die Karte dauerhaft aus.
        let close = app.buttons["list.shareHint.close"]
        XCTAssertTrue(close.waitForExistence(timeout: 8))
        close.tap()
        XCTAssertTrue(waitForDisappearance(of: hint))
        app.terminate()
        let again = launchApp(["--appearance=\(appearance)", "--tab=Korb"])
        XCTAssertTrue(again.descendants(matching: .any)["list.plan.summary"].firstMatch.waitForExistence(timeout: 20))
        XCTAssertFalse(again.descendants(matching: .any)["list.shareHint"].firstMatch.exists)
    }

    @MainActor
    private func onboardingSlide(appearance: String) {
        let app = launchApp(["--appearance=\(appearance)"], onboarding: true)
        let next = app.buttons["onboarding.next"]
        XCTAssertTrue(next.waitForExistence(timeout: 15))
        next.tap()
        settle(0.8)
        XCTAssertTrue(app.staticTexts["Einkauf clever aufteilen"].waitForExistence(timeout: 5))
        next.tap()
        settle(0.8)
        let title = app.staticTexts["Gemeinsam einkaufen"]
        XCTAssertTrue(title.waitForExistence(timeout: 5))
        XCTAssertTrue(title.isHittable)
        XCTAssertTrue(app.staticTexts[
            "Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort."].exists)
        attachScreenshot(of: app, named: "Einfuehrung-Gemeinsam-einkaufen-\(appearance)")
    }

    // MARK: - Helfer

    @MainActor
    private func waitForDisappearance(of element: XCUIElement, timeout: TimeInterval = 5) -> Bool {
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == NO"), object: element)
        return XCTWaiter.wait(for: [gone], timeout: timeout) == .completed
    }

    @MainActor
    private func createBasket(_ title: String, in app: XCUIApplication) {
        app.buttons["list.menu"].tap()
        let manage = app.buttons["list.menu.baskets"]
        XCTAssertTrue(manage.waitForExistence(timeout: 5))
        manage.tap()
        app.buttons["basket.create"].tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText(title)
        app.alerts.buttons["Speichern"].tap()
        XCTAssertTrue(app.buttons[title].waitForExistence(timeout: 8))
        app.navigationBars.buttons["Schließen"].tap()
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
