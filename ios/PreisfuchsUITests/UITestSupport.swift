import XCTest

/// Gemeinsame Helfer der UI-Tests: Start ohne Start-Animation und Einführung, Bilder mit lesbarem Namen.
extension XCTestCase {
    /// Tabs in ihrer Reihenfolge (Begriffe aus docs/BRANDING.md).
    static var tabTitles: [String] { ["Start", "Suche", "Angebote", "Korb", "Profil"] }

    /// Startargumente für Beispieldaten ohne Start-Animation und ohne Einführung.
    static func launchArguments(_ extra: [String] = [], onboarding: Bool = false) -> [String] {
        let german = extra.contains("-AppleLanguages") ? [] : ["-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        return ["--demo-data", "--skip-intro"] + german
            + (onboarding ? ["--reset-onboarding"] : ["--skip-onboarding"]) + extra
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
    func openMilk(in app: XCUIApplication, searchTabLabel: String = "Suche") {
        let searchTab = app.tabBars.buttons[searchTabLabel]
        XCTAssertTrue(searchTab.waitForExistence(timeout: 10))
        searchTab.tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("milch\n")
        let product = app.buttons["product.open.milk_15"].firstMatch
        XCTAssertTrue(product.waitForExistence(timeout: 10))
        product.tap()
        XCTAssertTrue(waitForBasketControl(in: app))
    }

    /// Korb-Aktion unten auf der offenen Produktseite: „In den Korb“ (`product.listAction`) oder, wenn der Artikel
    /// schon im Korb liegt, das Plus der Mengenwahl.
    @MainActor
    func basketControl(in app: XCUIApplication) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "identifier IN %@",
                                         ["product.listAction", "product.quantity.plus"])).firstMatch
    }

    @MainActor
    func waitForBasketControl(in app: XCUIApplication, timeout: TimeInterval = 5) -> Bool {
        basketControl(in: app).waitForExistence(timeout: timeout)
    }

    /// Menge des offenen Artikels laut Produktseite; 0 = nicht im Korb.
    @MainActor
    func openProductQuantity(in app: XCUIApplication) -> Int {
        let value = app.staticTexts["product.quantity.value"]
        guard value.exists else { return 0 }
        return Int(value.label.prefix(while: \.isNumber)) ?? 0
    }

    /// Stellt die Menge des offenen Artikels über die Produktseite ein; 0 nimmt ihn aus dem Korb. Andere Tests
    /// können ihn schon mit einer anderen Menge in den Korb gelegt haben.
    @MainActor
    func setOpenProductQuantity(_ target: Int, in app: XCUIApplication) {
        XCTAssertTrue(waitForBasketControl(in: app))
        for _ in 0..<12 {
            let current = openProductQuantity(in: app)
            if current == target { return }
            if current == 0 {
                app.buttons["product.listAction"].tap()
            } else if current < target {
                app.buttons["product.quantity.plus"].tap()
            } else {
                app.buttons["product.quantity.minus"].tap()
            }
            settle(0.4)
        }
        XCTAssertEqual(openProductQuantity(in: app), target)
    }

    /// Treffer als Kacheln zeigen; die Wahl gilt für Suche, Angebote und Kategorie und bleibt gespeichert.
    @MainActor
    func showTiles(in app: XCUIApplication, timeout: TimeInterval = 10) {
        let toggle = app.buttons["results.layout"]
        XCTAssertTrue(toggle.waitForExistence(timeout: timeout))
        if toggle.label == "Als Kacheln zeigen" {
            toggle.tap()
            settle(0.6)
        }
        XCTAssertEqual(toggle.label, "Als Liste zeigen")
    }

    /// Wartet, bis das Label eines Elements auf `suffix` endet (Zustand eines Knopfs nach einem Tipp).
    @MainActor
    func waitForLabel(of element: XCUIElement, endingWith suffix: String, timeout: TimeInterval = 5) -> Bool {
        let predicate = NSPredicate(format: "label ENDSWITH %@", suffix)
        let expectation = XCTNSPredicateExpectation(predicate: predicate, object: element)
        return XCTWaiter.wait(for: [expectation], timeout: timeout) == .completed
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

    /// Die Zeile im Blatt hat denselben sichtbaren Namen wie der Titel im Korb.
    @MainActor
    func basketOverviewRow(named name: String, in app: XCUIApplication) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@ AND label == %@",
                                         "basket.overview.row.", name)).firstMatch
    }

    /// Legt bis zu zwei sichtbare Produkte der Startseite in den Korb, damit der Korb nicht leer ist.
    /// Karten außerhalb des Bildschirms (weiter rechts in der Reihe) bleiben unberührt.
    @MainActor
    func fillBasket(in app: XCUIApplication) {
        let addable = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@ AND label CONTAINS %@",
                                                       "product.basket.", "in den Korb legen"))
        let window = app.windows.firstMatch.frame
        for _ in 0..<2 {
            let visible = addable.allElementsBoundByIndex.first { $0.exists && window.contains($0.frame) }
            guard let button = visible else { return }
            button.tap()
            settle(0.4)
        }
    }

    /// Tippt ein Textfeld an, bis es die Eingabe hat. Auf einem langsamen Test-Rechner geht der erste Tipp
    /// manchmal verloren, solange das Blatt noch einfährt; `typeText` scheitert dann ohne Tastatur-Fokus.
    @MainActor
    func focus(_ field: XCUIElement, attempts: Int = 3) {
        for _ in 0..<attempts {
            field.tap()
            for _ in 0..<10 {
                if field.value(forKey: "hasKeyboardFocus") as? Bool == true { return }
                settle(0.5)
            }
        }
    }

    /// Wartet, bis Bilder geladen und Übergänge fertig sind.
    @MainActor
    func settle(_ seconds: TimeInterval = 1.2) {
        RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    }
}
