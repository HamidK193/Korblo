import XCTest

/// Bilder aller Hauptseiten in Hell und Dunkel für den Vergleich mit der Android-App. CI lädt sie als
/// Artefakt „ios-screenshots“ hoch. Geprüft wird hier nur, dass jede Seite erreichbar ist.
final class ScreenshotTests: XCTestCase {
    @MainActor
    func testAllTabsLight() { captureTabs(appearance: "light") }

    @MainActor
    func testAllTabsDark() { captureTabs(appearance: "dark") }

    @MainActor
    func testProductPage() {
        for appearance in ["light", "dark"] {
            let app = launchApp(["--appearance=\(appearance)"])
            openMilk(in: app)
            settle()
            attachScreenshot(of: app, named: "Produkt-\(appearance)")
            for page in 2...3 {
                app.swipeUp()
                settle(0.6)
                attachScreenshot(of: app, named: "Produkt-\(appearance)-\(page)")
            }
            app.terminate()
        }
    }

    @MainActor
    func testSearchResultsCategoryAndLocation() {
        let app = launchApp(["--appearance=light"])
        // Kategorie von der Startseite aus.
        let category = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "home.category.")).firstMatch
        if category.waitForExistence(timeout: 10) {
            category.tap()
            settle()
            attachScreenshot(of: app, named: "Kategorie-light")
            app.navigationBars.buttons.firstMatch.tap()
        }
        // Standort.
        let location = app.buttons["location.open"]
        if location.waitForExistence(timeout: 5) {
            location.tap()
            settle()
            attachScreenshot(of: app, named: "Standort-light")
            app.swipeDown(velocity: .fast)
        }
        // Suchergebnis als Kacheln und als Liste.
        app.tabBars.buttons["Suche"].tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("milch\n")
        XCTAssertTrue(app.buttons["product.open.milk_15"].firstMatch.waitForExistence(timeout: 10))
        settle()
        attachScreenshot(of: app, named: "Suche-Ergebnis-light")
        let layout = app.descendants(matching: .any)["results.layout"].firstMatch
        if layout.exists {
            let other = layout.buttons.matching(NSPredicate(format: "isSelected == NO")).firstMatch
            if other.exists { other.tap() } else { layout.tap() }
            settle(0.6)
            attachScreenshot(of: app, named: "Suche-Ergebnis-Ansicht2-light")
        }
        // Angebote.
        app.tabBars.buttons["Angebote"].tap()
        settle()
        attachScreenshot(of: app, named: "Angebote-light-voll")
    }

    @MainActor
    func testIntroAndOnboarding() {
        // Mit Start-Animation und Einführung wie beim ersten Start.
        let app = XCUIApplication()
        app.launchArguments = ["--demo-data", "--reset-onboarding", "--appearance=light"]
        app.launch()
        attachScreenshot(of: app, named: "Intro")
        let intro = app.descendants(matching: .any)["intro.view"].firstMatch
        let gone = NSPredicate(format: "exists == NO")
        wait(for: [expectation(for: gone, evaluatedWith: intro)], timeout: 15)
        settle()
        attachScreenshot(of: app, named: "Einfuehrung-01")
        // Drei Folien, Standort, Märkte, Angebot der kurzen Einführung und sieben Karten: 13 Tipps auf
        // „Weiter“, dann stehen die Tabs da. Kein Schritt verlangt eine Eingabe.
        for step in 2...16 {
            if app.tabBars.buttons["Start"].exists && app.tabBars.buttons["Start"].isHittable { break }
            let next = app.buttons["onboarding.next"]
            guard next.waitForExistence(timeout: 3), next.isHittable else { break }
            next.tap()
            settle(0.8)
            attachScreenshot(of: app, named: String(format: "Einfuehrung-%02d", step))
        }
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 5))
    }

    // MARK: - Helfer

    @MainActor
    private func captureTabs(appearance: String) {
        let app = launchApp(["--appearance=\(appearance)"])
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 10))
        settle(2)
        fillBasket(in: app)
        for (index, title) in Self.tabTitles.enumerated() {
            let tab = app.tabBars.buttons[title]
            XCTAssertTrue(tab.exists)
            tab.tap()
            settle()
            attachScreenshot(of: app, named: "\(index + 1)-\(title)-\(appearance)")
            app.swipeUp()
            settle(0.6)
            attachScreenshot(of: app, named: "\(index + 1)-\(title)-\(appearance)-unten")
            app.swipeDown()
        }
        app.tabBars.buttons["Korb"].tap()
        let favorites = app.buttons["Favoriten"]
        if favorites.waitForExistence(timeout: 3) {
            favorites.tap()
            settle(0.6)
            attachScreenshot(of: app, named: "4-Korb-Favoriten-\(appearance)")
            app.buttons["Einkauf"].tap()
        }
    }

    /// Legt bis zu zwei sichtbare Produkte der Startseite in den Korb, damit der Korb nicht leer ist.
    @MainActor
    private func fillBasket(in app: XCUIApplication) {
        let addable = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@ AND label CONTAINS %@",
                                                       "product.basket.", "in den Korb legen"))
        for _ in 0..<2 {
            let button = addable.firstMatch
            guard button.waitForExistence(timeout: 3), button.isHittable else { return }
            button.tap()
            settle(0.4)
        }
    }

    /// Wartet, bis Bilder geladen und Übergänge fertig sind.
    @MainActor
    private func settle(_ seconds: TimeInterval = 1.2) {
        RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    }
}
