import XCTest

/// Gemeinsame Helfer der UI-Tests: Start ohne Start-Animation und Einführung, Bilder mit lesbarem Namen.
extension XCTestCase {
    /// Tabs in ihrer Reihenfolge (Begriffe aus docs/BRANDING.md).
    static var tabTitles: [String] { ["Start", "Suche", "Angebote", "Korb", "Profil"] }

    /// Startargumente für Beispieldaten ohne Start-Animation und ohne Einführung.
    static func launchArguments(_ extra: [String] = [], onboarding: Bool = false) -> [String] {
        ["--demo-data", "--skip-intro"] + (onboarding ? ["--reset-onboarding"] : ["--skip-onboarding"]) + extra
    }

    /// Startet die App mit Beispieldaten. `onboarding: true` zeigt die Einführung wie beim ersten Start.
    @MainActor
    func launchApp(_ extra: [String] = [], onboarding: Bool = false) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = Self.launchArguments(extra, onboarding: onboarding)
        app.launch()
        return app
    }

    /// Hängt ein Bild an; CI exportiert es unter diesem Namen (Artefakt „ios-screenshots“).
    @MainActor
    func attachScreenshot(of app: XCUIApplication, named name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// Sucht auf dem Tab „Suche“ nach Milch und öffnet die Produktseite der Beispiel-Milch.
    @MainActor
    func openMilk(in app: XCUIApplication) {
        app.tabBars.buttons["Suche"].tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("milch\n")
        let product = app.buttons["product.open.milk_15"].firstMatch
        XCTAssertTrue(product.waitForExistence(timeout: 10))
        product.tap()
        XCTAssertTrue(app.buttons["product.listAction"].waitForExistence(timeout: 5))
    }

    /// Wischt, bis das Element erreichbar ist (Listen legen Zeilen erst nahe am sichtbaren Bereich an).
    @MainActor
    func scrollTo(_ element: XCUIElement, in app: XCUIApplication, upwards: Bool = true, swipes: Int = 8) -> Bool {
        for _ in 0..<swipes {
            if element.exists && element.isHittable { return true }
            if upwards { app.swipeUp() } else { app.swipeDown() }
        }
        return element.exists && element.isHittable
    }
}
