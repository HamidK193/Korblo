import CoreLocation
import XCTest

/// Bilder mit echten Daten vom Server, so wie die App im Store-Build aussieht. CI setzt dafür die
/// öffentlichen Supabase-Werte (ios-checks.yml, „Live data for screenshots“); ohne sie zeigt die App
/// Beispieldaten. Geprüft wird nur, dass die Seiten erreichbar sind – der Inhalt ändert sich täglich.
final class LiveScreenshotTests: XCTestCase {
    @MainActor
    func testLiveScreens() {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: app)
        captureLocationMap(in: app)
        settle(8)
        attachScreenshot(of: app, named: "Live-1-Start")
        fillBasket(in: app)
        for page in 2...3 {
            app.swipeUp()
            settle(1.5)
            attachScreenshot(of: app, named: "Live-1-Start-\(page)")
        }

        app.tabBars.buttons["Suche"].tap()
        settle(2)
        attachScreenshot(of: app, named: "Live-2-Suche")
        let search = app.searchFields.firstMatch
        if search.waitForExistence(timeout: 5) {
            search.tap()
            search.typeText("milch\n")
            settle(5)
            attachScreenshot(of: app, named: "Live-2-Suche-milch")
            app.swipeUp()
            settle(1.5)
            attachScreenshot(of: app, named: "Live-2-Suche-milch-2")
        }

        app.tabBars.buttons["Angebote"].tap()
        settle(4)
        attachScreenshot(of: app, named: "Live-3-Angebote")
        let product = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.open.")).firstMatch
        if product.waitForExistence(timeout: 5) {
            product.tap()
            if app.buttons["product.listAction"].waitForExistence(timeout: 10) {
                settle(3)
                attachScreenshot(of: app, named: "Live-Produkt")
                app.swipeUp()
                settle(1.5)
                attachScreenshot(of: app, named: "Live-Produkt-2")
                app.swipeDown()
                app.swipeDown()
                let close = app.buttons["product.close"]
                if close.exists { close.tap() }
            }
        }

        app.tabBars.buttons["Korb"].tap()
        settle(3)
        attachScreenshot(of: app, named: "Live-4-Korb")
        app.tabBars.buttons["Profil"].tap()
        settle(2)
        attachScreenshot(of: app, named: "Live-5-Profil")
    }

    /// Karte an einem Ort ohne Filiale in der Mitte (Neubrandenburg, 2 km): Nur dort ist der Mittelpunkt zu sehen.
    /// In den Stadtbildern liegt immer eine Markt-Kachel über ihm, weil er unter den Kacheln gezeichnet wird.
    @MainActor
    func testMapCentre() {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        guard app.tabBars.buttons["Start"].waitForExistence(timeout: 20) else { return }
        setPostalCode("17033", in: app)
        settle(1.5)
        let location = app.buttons["location.open"]
        guard location.waitForExistence(timeout: 10) else { return }
        location.tap()
        if app.staticTexts["location.map.summary"].waitForExistence(timeout: 20) {
            let small = app.buttons["location.radius.2"]
            if small.exists, small.isHittable { small.tap() }
            settle(6)
            attachScreenshot(of: app, named: "Live-Standort-Karte-Mitte")
        }
        app.buttons["Abbrechen"].tap()
        // Die folgenden Tests erwarten wieder die übliche Postleitzahl.
        setPostalCode("70173", in: app)
    }

    /// „Meinen Standort verwenden“ mit einem vorgegebenen Standort (München, Marienplatz): Die Freigabe wird
    /// einmal erlaubt, danach steht die Postleitzahl im Feld und die Karte zeigt das Gebiet. Ohne Systemdialog
    /// oder Ortsdienst entsteht nur das Bild; geprüft wird nichts, weil beides vom Simulator abhängt.
    @MainActor
    func testMyLocation() {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        let location = app.buttons["location.open"]
        guard location.waitForExistence(timeout: 20) else { return }
        location.tap()
        let button = app.buttons["location.useMine"]
        guard button.waitForExistence(timeout: 5), button.isHittable else { return }
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 48.1372, longitude: 11.5756))
        button.tap()
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let allow = springboard.buttons.matching(NSPredicate(format:
            "label CONTAINS[c] 'Once' OR label CONTAINS[c] 'Einmal'")).firstMatch
        if allow.waitForExistence(timeout: 10) {
            let prompt = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            prompt.name = "Live-Standort-Freigabe"
            prompt.lifetime = .keepAlways
            add(prompt)
            allow.tap()
        }
        settle(12)
        attachScreenshot(of: app, named: "Live-Standort-Mein-Standort")
        let cancel = app.buttons["Abbrechen"]
        if cancel.exists, cancel.isHittable { cancel.tap() }
    }

    /// Karte im Standort-Blatt mit den Filialen im Umkreis, erst mit dem gespeicherten Umkreis, dann mit 10 km.
    @MainActor
    private func captureLocationMap(in app: XCUIApplication) {
        settle(1.5)
        let location = app.buttons["location.open"]
        guard location.waitForExistence(timeout: 10) else { return }
        location.tap()
        let summary = app.staticTexts["location.map.summary"]
        guard summary.waitForExistence(timeout: 20) else {
            attachScreenshot(of: app, named: "Live-Standort-ohne-Karte")
            app.buttons["Abbrechen"].tap()
            return
        }
        settle(4)
        attachScreenshot(of: app, named: "Live-Standort-Karte-5km")
        app.buttons["location.radius.10"].tap()
        settle(6)
        attachScreenshot(of: app, named: "Live-Standort-Karte-10km")
        // Eine Kachel mit Zähler antippen: Die Karte vergrößert sich, die Filialen stehen einzeln.
        let group = app.buttons.matching(NSPredicate(format: "label CONTAINS ' Filialen: '")).firstMatch
        if group.waitForExistence(timeout: 3), group.isHittable {
            group.tap()
            settle(3)
            attachScreenshot(of: app, named: "Live-Standort-Karte-Gruppe")
        }
        // Eine Filiale antippen: Anschrift und Entfernung stehen dann unter der Karte.
        let marker = app.buttons.matching(NSPredicate(format: "label ENDSWITH ' km' AND label CONTAINS ','")).firstMatch
        if marker.waitForExistence(timeout: 3), marker.isHittable {
            marker.tap()
            settle(1)
            attachScreenshot(of: app, named: "Live-Standort-Karte-Filiale")
        }
        app.buttons["Abbrechen"].tap()
    }

    /// Setzt den Standort über das Standort-Blatt der Startseite.
    @MainActor
    private func setPostalCode(_ code: String, in app: XCUIApplication) {
        let location = app.buttons["location.open"]
        guard location.waitForExistence(timeout: 10) else { return }
        location.tap()
        let field = app.textFields["location.postalCode"]
        guard field.waitForExistence(timeout: 5) else { return }
        let old = field.value as? String ?? ""
        focus(field)
        if !old.isEmpty, old.allSatisfy(\.isNumber) {
            field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count))
        }
        field.typeText(code)
        let save = app.buttons["location.save"]
        if save.isEnabled { save.tap() }
    }
}
