import XCTest

/// Durchgang durch die Seiten, die in `ScreenshotTests` fehlen: Korb mit Marktvergleich und Einkaufsmodus, alle
/// Unterseiten des Profils, Filter, Preisdetails sowie die Hauptseiten mit großer Schrift. Geprüft wird nur, dass
/// die Seiten erreichbar sind; die Bilder gehen als Artefakt „ios-screenshots“ in die Sichtprüfung.
final class WalkthroughScreenshotTests: XCTestCase {
    /// Große Schrift aus den Bedienungshilfen (Stufe „AX L“), wie sie iOS selbst als Startargument annimmt.
    private static let largeText = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"]

    @MainActor
    func testBasketComparisonAndShoppingMode() {
        let app = launchApp(["--appearance=light"])
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 10))
        settle(2)
        fillBasket(in: app)
        app.tabBars.buttons["Korb"].tap()
        let start = app.buttons["list.startShopping"]
        XCTAssertTrue(start.waitForExistence(timeout: 5))

        // „Läden wählen“ steht im Menü „…“ (UX v3).
        let menu = app.buttons["list.menu"]
        if menu.waitForExistence(timeout: 5) {
            menu.tap()
            settle(0.6)
            attachScreenshot(of: app, named: "Korb-Menue")
            let compare = app.buttons["Läden wählen"]
            if compare.waitForExistence(timeout: 3) {
                compare.tap()
                settle()
                attachScreenshot(of: app, named: "Korb-Marktvergleich")
                leave(app)
            }
        }
        let article = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.open.")).firstMatch
        if scrollTo(article, in: app, swipes: 3) {
            article.tap()
            settle()
            attachScreenshot(of: app, named: "Korb-Artikel")
            dismissSheet(in: app)
        }

        XCTAssertTrue(scrollTo(start, in: app, upwards: false, swipes: 3))
        start.tap()
        let done = app.buttons["shopping.done"]
        XCTAssertTrue(done.waitForExistence(timeout: 5))
        settle()
        attachScreenshot(of: app, named: "Einkaufsmodus")
        let item = app.descendants(matching: .any)
            .matching(NSPredicate(format: "identifier BEGINSWITH %@", "shopping.item.")).firstMatch
        if item.exists, item.isHittable {
            item.tap()
            settle(0.6)
            attachScreenshot(of: app, named: "Einkaufsmodus-abgehakt")
        }
        done.tap()
        XCTAssertTrue(app.descendants(matching: .any)["shopping.done.title"].firstMatch.waitForExistence(timeout: 5))
        settle()
        attachScreenshot(of: app, named: "Einkauf-erledigt")

        // „Korb leeren“ fragt nach; danach ist der Korb leer und zeigt seinen leeren Zustand.
        app.buttons["shopping.done.empty"].tap()
        settle(0.8)
        attachScreenshot(of: app, named: "Einkauf-Korb-leeren")
        let removeAll = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@ AND NOT label BEGINSWITH %@",
                                                         "Artikel entfernen", "Nur")).firstMatch
        XCTAssertTrue(removeAll.waitForExistence(timeout: 3))
        removeAll.tap()
        XCTAssertTrue(app.buttons["basket.empty.findProducts"].waitForExistence(timeout: 5))
        settle()
        attachScreenshot(of: app, named: "Korb-leer")
    }

    @MainActor
    func testFilterNotificationsAndPriceDetails() {
        let app = launchApp(["--appearance=light"])
        let bell = app.descendants(matching: .any)["home.notifications"].firstMatch
        if bell.waitForExistence(timeout: 10), bell.isHittable {
            bell.tap()
            settle()
            attachScreenshot(of: app, named: "Start-Mitteilungen")
            leave(app)
        }

        // Filter gibt es erst mit Treffern.
        app.tabBars.buttons["Suche"].tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("milch\n")
        let product = app.buttons["product.open.milk_15"].firstMatch
        XCTAssertTrue(product.waitForExistence(timeout: 10))
        let filter = app.descendants(matching: .any)["search.filter"].firstMatch
        if filter.waitForExistence(timeout: 3), filter.isHittable {
            filter.tap()
            settle()
            attachScreenshot(of: app, named: "Suche-Filter")
            app.swipeUp()
            settle(0.6)
            attachScreenshot(of: app, named: "Suche-Filter-2")
            leave(app)
        }

        app.tabBars.buttons["Angebote"].tap()
        let markets = app.descendants(matching: .any)["offers.markets"].firstMatch
        if markets.waitForExistence(timeout: 5), markets.isHittable {
            markets.tap()
            settle(0.8)
            attachScreenshot(of: app, named: "Angebote-Maerkte")
        }

        app.tabBars.buttons["Suche"].tap()
        XCTAssertTrue(product.waitForExistence(timeout: 5))
        product.tap()
        XCTAssertTrue(app.buttons["product.listAction"].waitForExistence(timeout: 5))
        capturePricePanels(in: app)
        let observation = app.descendants(matching: .any)
            .matching(NSPredicate(format: "identifier BEGINSWITH %@", "observation.")).firstMatch
        if scrollTo(observation, in: app, upwards: false, swipes: 6) || scrollTo(observation, in: app, swipes: 6) {
            observation.tap()
            if app.descendants(matching: .any)["priceDetails.sheet"].firstMatch.waitForExistence(timeout: 3) {
                settle()
                attachScreenshot(of: app, named: "Produkt-Preisdetails")
                leave(app)
            }
        }
        let feedback = app.descendants(matching: .any)["feedback.open"].firstMatch
        if scrollTo(feedback, in: app, swipes: 8) {
            feedback.tap()
            settle()
            attachScreenshot(of: app, named: "Produkt-Rueckmeldung")
            leave(app)
        }
    }

    @MainActor
    func testLargeText() {
        let app = launchApp(["--appearance=light"] + Self.largeText)
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 10))
        settle(2)
        fillBasket(in: app)
        for (index, title) in Self.tabTitles.enumerated() {
            let tab = app.tabBars.buttons[title]
            XCTAssertTrue(tab.exists)
            tab.tap()
            settle()
            attachScreenshot(of: app, named: "Gross-\(index + 1)-\(title)")
            app.swipeUp()
            settle(0.6)
            attachScreenshot(of: app, named: "Gross-\(index + 1)-\(title)-unten")
            app.swipeDown()
        }

        app.tabBars.buttons["Korb"].tap()
        let start = app.buttons["list.startShopping"]
        if scrollTo(start, in: app, swipes: 4) {
            start.tap()
            settle()
            attachScreenshot(of: app, named: "Gross-Einkaufsmodus")
            app.buttons["shopping.close"].tap()
            settle(0.8)
        }

        app.tabBars.buttons["Start"].tap()
        let location = app.buttons["location.open"]
        if location.waitForExistence(timeout: 5), location.isHittable {
            location.tap()
            settle()
            attachScreenshot(of: app, named: "Gross-Standort")
            app.buttons["Abbrechen"].tap()
            settle(0.8)
        }

        openMilk(in: app)
        settle()
        attachScreenshot(of: app, named: "Gross-Produkt")
        app.swipeUp()
        settle(0.6)
        attachScreenshot(of: app, named: "Gross-Produkt-2")
        capturePricePanels(in: app, prefix: "Gross-")
    }

    @MainActor
    func testProfilePages() {
        let app = launchApp(["--appearance=light"])
        let tab = app.tabBars.buttons["Profil"]
        XCTAssertTrue(tab.waitForExistence(timeout: 10))
        tab.tap()
        // Von oben nach unten, damit ein Wischen nach oben reicht. `scrolls`: weitere Bilder nach einem Wisch.
        let pages: [(id: String, name: String, scrolls: Int, required: Bool)] = [
            ("profile.login", "Anmelden", 0, false), ("profile.plus", "Plus", 1, true),
            ("profile.stores", "Maerkte", 1, true), ("profile.alerts", "Mitteilungen", 0, true),
            ("report.open", "Preis-melden", 1, true), ("receipt.open", "Kassenbon", 1, true),
            ("profile.sources", "Datenquellen", 2, true), ("profile.legal", "Rechtliches", 1, true),
            ("profile.help", "Hilfe", 2, true)
        ]
        for page in pages {
            let entry = app.descendants(matching: .any)[page.id].firstMatch
            guard scrollTo(entry, in: app, swipes: 5) else {
                if page.required { XCTFail("Profil: \(page.id) ist nicht erreichbar") }
                continue
            }
            entry.tap()
            settle()
            attachScreenshot(of: app, named: "Profil-\(page.name)")
            for index in 0..<page.scrolls {
                app.swipeUp()
                settle(0.6)
                attachScreenshot(of: app, named: "Profil-\(page.name)-\(index + 2)")
            }
            leave(app)
            XCTAssertTrue(tab.isHittable, "Nach \(page.id) führt kein Weg zurück ins Profil")
        }
    }

    // MARK: - Helfer

    @MainActor
    private func capturePricePanels(in app: XCUIApplication, prefix: String = "") {
        let history = app.buttons["product.priceHistory"]
        guard tapDisclosure(history, in: app, expanded: true) else { return }
        settle()
        let historyContent = app.descendants(matching: .any)["product.priceHistory.content"].firstMatch
        guard historyContent.waitForExistence(timeout: 5), scrollProductTo(historyContent, in: app, with: history) else {
            XCTFail("Der Inhalt des geöffneten Preisverlaufs ist nicht sichtbar")
            return
        }
        attachScreenshot(of: app, named: "\(prefix)Produkt-Preisverlauf")
        guard tapDisclosure(history, in: app, expanded: false) else { return }
        XCTAssertFalse(historyContent.exists)

        let alarm = app.buttons["product.alarm.section"]
        guard tapDisclosure(alarm, in: app, expanded: true) else { return }
        let target = app.textFields["product.alarm.target"]
        guard target.waitForExistence(timeout: 5), scrollProductTo(target, in: app, with: alarm) else {
            XCTFail("Das Formular des geöffneten Preisalarms ist nicht sichtbar")
            return
        }
        attachScreenshot(of: app, named: "\(prefix)Produkt-Preisalarm")
        guard tapDisclosure(alarm, in: app, expanded: false) else { return }
        XCTAssertFalse(target.exists)
    }

    @MainActor
    private func tapDisclosure(_ button: XCUIElement, in app: XCUIApplication, expanded: Bool) -> Bool {
        guard scrollProductTo(button, in: app, forwards: expanded), button.isHittable else {
            XCTFail("\(button.identifier) liegt außerhalb des tippbaren Produktinhalts")
            return false
        }
        button.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        let value = expanded ? "ausgeklappt" : "eingeklappt"
        let state = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", value), object: button)
        let reached = XCTWaiter.wait(for: [state], timeout: 5) == .completed
        XCTAssertTrue(reached, "\(button.identifier) wechselt nicht auf \(value)")
        return reached
    }

    /// XCUITest kann den Scroll-Inhalt auch hinter der festen Kopf- oder Fußleiste als tippbar melden.
    @MainActor
    private func scrollProductTo(_ element: XCUIElement, in app: XCUIApplication,
                                 with header: XCUIElement? = nil, forwards: Bool = true) -> Bool {
        let window = app.windows.firstMatch
        let windowFrame = window.frame
        let top = app.buttons["product.close"].frame.maxY + 16
        let bottom = app.buttons["product.listAction"].frame.minY - 24
        let visibleHeight = bottom - top
        guard visibleHeight > 0 else { return false }
        let visibleCenter = (top + bottom) / 2
        let origin = window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0))

        for attempt in 0...12 {
            var frame = element.exists ? element.frame : .null
            if !frame.isEmpty, let header, header.exists {
                let panel = frame.union(header.frame)
                if panel.height <= visibleHeight { frame = panel }
            }
            if !frame.isEmpty, frame.minY >= top, frame.maxY <= bottom { return true }
            if attempt == 12 { break }

            let distance = frame.isEmpty ? (forwards ? visibleHeight : -visibleHeight) : frame.midY - visibleCenter
            let maxDrag = visibleHeight * 0.4
            let drag = min(maxDrag, max(-maxDrag, distance))
            let start = origin.withOffset(CGVector(dx: 0, dy: visibleCenter + drag / 2 - windowFrame.minY))
            let end = origin.withOffset(CGVector(dx: 0, dy: visibleCenter - drag / 2 - windowFrame.minY))
            start.press(forDuration: 0.08, thenDragTo: end)
            settle(0.3)
        }
        return false
    }

    /// Schließt die oberste Seite: Blätter über „Schließen“, „Fertig“ oder „Abbrechen“ (der oberste tippbare Knopf
    /// zählt, darunter liegende Blätter haben oft denselben), Unterseiten über den Zurück-Knopf.
    @MainActor
    private func leave(_ app: XCUIApplication) {
        for title in ["Schließen", "Fertig", "Abbrechen"] {
            let matches = app.buttons.matching(NSPredicate(format: "label == %@", title)).allElementsBoundByIndex
            if let button = matches.last(where: { $0.exists && $0.isHittable }) {
                button.tap()
                settle(0.8)
                return
            }
        }
        let back = app.navigationBars.buttons.firstMatch
        if back.exists, back.isHittable {
            back.tap()
            settle(0.8)
        }
    }

    /// Schließt ein halbhohes Blatt ohne eigenen Knopf mit einem Tipp auf die abgedunkelte Fläche darüber.
    @MainActor
    private func dismissSheet(in app: XCUIApplication) {
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
        settle(0.8)
    }
}
