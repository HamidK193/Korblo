import CoreLocation
import XCTest

/// Bilder mit echten Daten vom Server, so wie die App im Store-Build aussieht. CI setzt dafür die
/// öffentlichen Supabase-Werte (ios-checks.yml, „Live data for screenshots“); ohne sie zeigt die App
/// Beispieldaten. Geprüft wird nur, dass die Seiten erreichbar sind – der Inhalt ändert sich täglich.
final class LiveScreenshotTests: XCTestCase {
    private var captureDuoDisplays = false
    private var captureDuoDefaultPose = false
    private var captureDuoInnerOnly = false
    private var didCaptureDuoInner = false

    @MainActor
    func testLiveHome() {
        // Neue Startseite mit echten Daten (docs/APP_ABGLEICH.md „Start: neue Reihen“): nur Karten mit Bild,
        // „Hilf mit“, „Märkte in deiner Nähe“, Kategorie-Reihen und kurzer Fußbereich.
        executionTimeAllowance = 900
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: app)
        settle(8)
        attachScreenshot(of: app, named: "Live-Start-neu-1")
        for page in 2...8 {
            app.swipeUp()
            settle(2)
            attachScreenshot(of: app, named: "Live-Start-neu-\(page)")
        }
    }

    /// Bilder für UX v3 (docs/UX_V3_EINFACH.md) vor und nach dem Umbau, gedacht für die Prüfgröße iPhone 13
    /// (ios-checks mit `simulator: iPhone 13`): Start mit leerem Korb, Suche leer und mit Eingabe, Korb mit vier
    /// Artikeln, danach Start mit vollem Korb. Je Seite der erste Bildschirm und ein Bild nach dem Rollen.
    @MainActor
    func testUXScreens() {
        executionTimeAllowance = 1500
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: app)
        settle(8)
        attachScreenshot(of: app, named: "UX-1-Start-1")
        for page in 2...3 {
            app.swipeUp()
            settle(2)
            attachScreenshot(of: app, named: "UX-1-Start-\(page)")
        }

        app.tabBars.buttons["Suche"].tap()
        settle(2)
        attachScreenshot(of: app, named: "UX-3-Suche-leer")
        let search = app.searchFields.firstMatch
        if search.waitForExistence(timeout: 5) {
            focus(search)
            search.typeText("milch\n")
            settle(5)
            attachScreenshot(of: app, named: "UX-3-Suche-milch-1")
            for _ in 0..<2 { fillBasket(in: app) }
            app.swipeUp()
            settle(1.5)
            attachScreenshot(of: app, named: "UX-3-Suche-milch-2")
            fillBasket(in: app)
        }

        app.tabBars.buttons["Korb"].tap()
        settle(4)
        attachScreenshot(of: app, named: "UX-2-Korb-1")
        app.swipeUp()
        settle(1.5)
        attachScreenshot(of: app, named: "UX-2-Korb-2")
        // Menü „…“ (UX v3); ein Tipp außerhalb schließt es wieder.
        let menu = app.buttons["list.menu"]
        if menu.exists {
            app.swipeDown()
            settle(1)
            menu.tap()
            settle(1)
            attachScreenshot(of: app, named: "UX-2-Korb-Menue")
            app.buttons["Einkauf"].tap()
            settle(1)
        }

        app.tabBars.buttons["Start"].tap()
        settle(3)
        // Zurück nach oben (Start ist vom ersten Durchgang zweimal gerollt); ein drittes Wischen würde neu laden.
        for _ in 0..<2 { app.swipeDown() }
        settle(2)
        attachScreenshot(of: app, named: "UX-1-Start-Korb-1")
        app.swipeUp()
        settle(2)
        attachScreenshot(of: app, named: "UX-1-Start-Korb-2")

        // Suche ohne Eingabe, jetzt mit „Zuletzt gesucht“.
        app.tabBars.buttons["Suche"].tap()
        settle(1)
        let cancel = app.buttons["Abbrechen"]
        if !cancel.exists { app.searchFields.firstMatch.tap() }
        if cancel.waitForExistence(timeout: 3) { cancel.tap() }
        settle(1.5)
        attachScreenshot(of: app, named: "UX-3-Suche-zuletzt")
    }

    /// Ladezeit von Start vorher (Reihen aus allen Preisen, `--legacy-start`) und nachher (`start_page`), je zweimal
    /// ohne gespeicherten Preisstand. Die App misst selbst vom Start bis zur ersten Reihe mit Bildern
    /// (`--measure-start`, `StartTiming`); so zählt das Warten von XCTest nicht mit.
    @MainActor
    func testLiveStartTiming() {
        executionTimeAllowance = 1200
        let base = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        let setup = XCUIApplication()
        setup.launchArguments = base
        setup.launch()
        XCTAssertTrue(setup.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: setup)
        settle(3)
        setup.terminate()
        var results: [String] = []
        for round in 1...2 {
            for legacy in [true, false] {
                let app = XCUIApplication()
                app.launchArguments = base + ["--measure-start", "--no-price-snapshot"] + (legacy ? ["--legacy-start"] : [])
                app.launch()
                let label = app.staticTexts["home.startTime"]
                let text = label.waitForExistence(timeout: 90) ? label.label : "keine Reihe nach 90 s"
                results.append("\(legacy ? "vorher (alle Preise)" : "nachher (start_page)") \(round): \(text)")
                if round == 1 { attachScreenshot(of: app, named: legacy ? "Start-vorher" : "Start-nachher") }
                app.terminate()
            }
        }
        let summary = results.joined(separator: "\n")
        print("START-LADEZEIT\n\(summary)")
        let attachment = XCTAttachment(string: summary)
        attachment.name = "Start-Ladezeit"
        attachment.lifetime = .keepAlways
        add(attachment)
        XCTAssertFalse(results.contains { $0.contains("keine Reihe") }, summary)
    }

    /// Angebote auf Produktkarten einheitlich (docs/UX_V3_EINFACH.md): Start, Angebote und Suche als Kacheln mit
    /// echten Daten, hell und dunkel. Geprüft wird, dass die Karten einer Reihe gleich hoch sind; welche Angebote
    /// erscheinen, ändert sich täglich.
    @MainActor
    func testLiveOfferTiles() {
        executionTimeAllowance = 1500
        for appearance in ["light", "dark"] {
            let app = XCUIApplication()
            app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=\(appearance)"]
            app.launch()
            XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
            if appearance == "light" { setPostalCode("70173", in: app) }
            settle(8)
            attachScreenshot(of: app, named: "Kacheln-Start-\(appearance)")
            app.swipeUp()
            settle(2)
            attachScreenshot(of: app, named: "Kacheln-Start-\(appearance)-2")

            app.tabBars.buttons["Angebote"].tap()
            showTiles(in: app, timeout: 60)
            let cards = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.open."))
            XCTAssertTrue(cards.firstMatch.waitForExistence(timeout: 30))
            settle(4)
            attachScreenshot(of: app, named: "Kacheln-Angebote-\(appearance)")
            assertRowsHaveEqualHeight(cards)
            app.swipeUp()
            settle(2)
            attachScreenshot(of: app, named: "Kacheln-Angebote-\(appearance)-2")

            app.tabBars.buttons["Suche"].tap()
            let search = app.searchFields.firstMatch
            if search.waitForExistence(timeout: 5) {
                search.tap()
                search.typeText("milch\n")
                settle(5)
                attachScreenshot(of: app, named: "Kacheln-Suche-\(appearance)")
            }
            app.terminate()
        }
    }

    /// Je zwei Karten mit derselben Oberkante (eine Reihe im Raster) sind gleich hoch.
    @MainActor
    private func assertRowsHaveEqualHeight(_ cards: XCUIElementQuery) {
        let frames = (0..<min(cards.count, 6)).map { cards.element(boundBy: $0).frame }
        var pairs = 0
        for (index, frame) in frames.enumerated() {
            for other in frames[(index + 1)...] where abs(other.minY - frame.minY) < 1 {
                XCTAssertEqual(other.height, frame.height, accuracy: 1, "Karten einer Reihe: \(frame) und \(other)")
                pairs += 1
            }
        }
        XCTAssertGreaterThan(pairs, 0, "Keine Reihe mit zwei Karten gefunden")
    }

    /// Eckknopf auf den Angebots-Kacheln mit echten Daten (docs/UX_V3_EINFACH.md, „Produktkarte und Produktseite“):
    /// eine Karte mit Menge 2, eine mit Haken, die übrigen Butter-Gelb, dazu die Produktseite mit der Mengenwahl.
    /// Hell und dunkel. Geprüft werden nur die Zustände; welche Angebote erscheinen, ändert sich täglich.
    @MainActor
    func testLiveOfferCornerButton() {
        executionTimeAllowance = 900
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: app)
        app.tabBars.buttons["Angebote"].tap()
        showTiles(in: app, timeout: 60)

        let addable = NSPredicate(format: "identifier BEGINSWITH %@ AND label ENDSWITH %@",
                                  "product.basket.", "in den Korb legen")
        let first = app.buttons.matching(addable).firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 30))
        settle(4)
        attachScreenshot(of: app, named: "Live-Eckknopf-Angebote-vorher")
        let id = String(first.identifier.dropFirst("product.basket.".count))
        let corner = app.buttons["product.basket.\(id)"].firstMatch
        let card = app.buttons["product.open.\(id)"].firstMatch
        XCTAssertEqual(corner.frame.midY, card.frame.minY, accuracy: 2)
        corner.tap()
        XCTAssertTrue(waitForLabel(of: corner, endingWith: "1 im Korb, Menge ändern"), corner.label)

        card.tap()
        let plus = app.buttons["product.quantity.plus"]
        XCTAssertTrue(plus.waitForExistence(timeout: 15))
        plus.tap()
        let value = app.staticTexts["product.quantity.value"]
        XCTAssertTrue(waitForLabel(of: value, endingWith: "2 im Korb"), value.label)
        settle(2)
        attachScreenshot(of: app, named: "Live-Eckknopf-Produktseite-hell")
        app.buttons["product.close"].tap()
        XCTAssertTrue(waitForLabel(of: corner, endingWith: "2 im Korb, Menge ändern"), corner.label)

        let second = app.buttons.matching(addable).firstMatch
        if second.waitForExistence(timeout: 5) {
            second.tap()
            settle(1)
        }
        attachScreenshot(of: app, named: "Live-Eckknopf-Angebote-hell")
        app.terminate()

        let dark = XCUIApplication()
        dark.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=dark"]
        dark.launch()
        XCTAssertTrue(dark.tabBars.buttons["Angebote"].waitForExistence(timeout: 20))
        dark.tabBars.buttons["Angebote"].tap()
        let darkCorner = dark.buttons["product.basket.\(id)"].firstMatch
        XCTAssertTrue(darkCorner.waitForExistence(timeout: 60))
        settle(4)
        attachScreenshot(of: dark, named: "Live-Eckknopf-Angebote-dunkel")
        dark.buttons["product.open.\(id)"].firstMatch.tap()
        XCTAssertTrue(dark.buttons["product.quantity.plus"].waitForExistence(timeout: 15))
        settle(2)
        attachScreenshot(of: dark, named: "Live-Eckknopf-Produktseite-dunkel")
    }

    @MainActor
    func testLiveScreens() {
        // Mit echten Daten wartet XCTest oft lange, bis die App ruhig ist (bis zu 20 Minuten, 13.12.2026).
        executionTimeAllowance = 1800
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
            if waitForBasketControl(in: app, timeout: 10) {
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

    /// Echte Angebotskarten, denselben Korb und das geöffnete Teilen-Blatt aufnehmen.
    /// Keine Anmeldung, kein Versand und keine Testprodukte.
    @MainActor
    func testStoreScreens() {
        executionTimeAllowance = 1200
        let app = launchStoreApp()
        captureStoreOffers(in: app)
        for _ in 0..<2 { fillBasket(in: app) }
        captureStoreBasket(in: app)
    }

    @MainActor
    func testStoreFollowUpScreens() throws {
        executionTimeAllowance = 1200
        let app = launchStoreApp()
        let brandResult = try populateStoreBasket(in: app)
        try captureStoreShopping(in: app)
        try brandResult.get()
    }

    @MainActor
    func testStoreAllScreens() throws {
        executionTimeAllowance = 1500
        let app = launchStoreApp()
        captureStoreOffers(in: app)
        let brandResult = try populateStoreBasket(in: app)
        captureStoreBasket(in: app)
        app.buttons["Schließen"].firstMatch.tap()
        try captureStoreShopping(in: app)
        try brandResult.get()
    }

    #if targetEnvironment(simulator) && STORE_DUO_HINGE
    @MainActor
    func testStoreDuoActiveScreens() throws {
        captureDuoDefaultPose = true
        try testStoreAllScreens()
    }

    @MainActor
    func testStoreDuoInnerScreens() throws {
        executionTimeAllowance = 1200
        let hinge = try XCTUnwrap(XCUIDevice.shared.hinge)
        hinge.angle = .pi
        settle(4)
        print("Duo-Scharnier beim Start: \(hinge.angle * 180 / .pi) Grad")
        captureDuoInnerOnly = true
        let app = launchStoreApp()
        captureStoreOffers(in: app)
        guard didCaptureDuoInner else { return }

        let brandResult = try populateStoreBasket(in: app)
        let basket = storeTab("Korb", in: app)
        if basket.exists && basket.isHittable {
            basket.tap()
        } else {
            app.terminate()
            app.launchArguments.append("--tab=Korb")
            app.launch()
        }
        captureOpenStoreBasket(in: app)
        app.buttons["Schließen"].firstMatch.tap()
        try captureStoreShopping(in: app)
        try brandResult.get()
    }

    @MainActor
    func testStoreDuoScreens() throws {
        let hinge = try XCTUnwrap(XCUIDevice.shared.hinge, "Der gewählte Simulator hat kein steuerbares Duo-Scharnier.")
        XCUIDevice.shared.orientation = .portrait
        hinge.angle = 0
        captureDuoDisplays = true
        try testStoreAllScreens()
    }
    #endif

    @MainActor
    private func launchStoreApp() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light",
                               "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        app.launch()
        XCTAssertTrue(storeTab("Start", in: app).waitForExistence(timeout: 30))
        setPostalCode("70173", in: app)
        settle(6)
        return app
    }

    @MainActor
    private func storeTab(_ title: String, in app: XCUIApplication) -> XCUIElement {
        let tab = app.tabBars.buttons[title].firstMatch
        return tab.exists ? tab : app.buttons[title].firstMatch
    }

    @MainActor
    private func captureStoreOffers(in app: XCUIApplication) {
        storeTab("Angebote", in: app).tap()
        showTiles(in: app, timeout: 60)
        let cards = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.open."))
        guard cards.firstMatch.waitForExistence(timeout: 45) else {
            XCTFail("Keine Produkte aus dem aktuellen Angebotskatalog.")
            return
        }
        settle(6)
        attachStoreFrames(storeFrames(in: app), named: "01-Angebote")
    }

    @MainActor
    private func captureStoreBasket(in app: XCUIApplication) {
        storeTab("Korb", in: app).tap()
        captureOpenStoreBasket(in: app)
    }

    @MainActor
    private func captureOpenStoreBasket(in app: XCUIApplication) {
        let summary = app.descendants(matching: .any)["list.plan.summary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 30))
        settle(3)
        XCTAssertTrue(summary.label.contains("Artikeln mit Preis") || summary.label.contains("Teilsumme"), summary.label)
        attachStoreFrames(storeFrames(in: app), named: "02-Korb")
        let share = app.buttons["list.share"]
        XCTAssertTrue(share.waitForExistence(timeout: 8))
        share.tap()
        let together = app.buttons["share.together"]
        XCTAssertTrue(together.waitForExistence(timeout: 10))
        XCTAssertTrue(together.label.contains("Gemeinsam bearbeiten"))
        XCTAssertTrue(app.buttons["share.copy"].firstMatch.label.contains("Als Kopie senden"))
        settle(1)
        attachStoreFrames(storeFrames(in: app), named: "03-Korb-teilen")
    }

    @MainActor
    private func populateStoreBasket(in app: XCUIApplication) throws -> Result<Void, Error> {
        storeTab("Suche", in: app).tap()
        // Auch wenn kein Artikel einen Grundpreis hat, bleibt der Einkaufsmodus prüfbar.
        let brandResult = Result { try captureStoreBrand(in: app) }
        for (query, brand) in [("Pasta Barilla", "Barilla"), ("Jacobs Auslese", "Jacobs"), ("Kerrygold", "Kerrygold")] {
            try enterStoreSearch(query, in: app)
            let cards = storeSearchCards(named: brand, in: app)
            guard cards.firstMatch.waitForExistence(timeout: 10) else { continue }
            for card in cards.allElementsBoundByIndex where card.isHittable {
                guard let id = storeArticleID(from: card) else { continue }
                let add = app.buttons.matching(NSPredicate(format: "identifier ==[c] %@", "product.basket.\(id)")).firstMatch
                guard add.exists, add.isHittable else { continue }
                if add.label.contains("in den Korb legen") { add.tap() }
                break
            }
        }
        return brandResult
    }

    @MainActor
    private func storeSearchCards(named brand: String, in app: XCUIApplication) -> XCUIElementQuery {
        app.buttons.matching(NSPredicate(
            format: "(identifier BEGINSWITH %@ OR identifier BEGINSWITH %@) AND NOT identifier BEGINSWITH %@ AND label CONTAINS[c] %@ AND label CONTAINS %@ AND NOT label CONTAINS[c] %@",
            "search.article.", "product.open.", "search.article.comparable.", brand, "€", "Demo-Preis"
        ))
    }

    @MainActor
    private func storeArticleID(from card: XCUIElement) -> Substring? {
        guard let id = card.identifier.split(separator: ".", omittingEmptySubsequences: false).last,
              UUID(uuidString: String(id)) != nil else { return nil }
        return id
    }

    @MainActor
    private func captureStoreBrand(in app: XCUIApplication) throws {
        let price = app.descendants(matching: .any)["product.bestPrice"].firstMatch
        let close = app.buttons["product.close"]
        for (query, brand) in [("Pasta Barilla", "Barilla"), ("Jacobs Auslese", "Jacobs"),
                               ("Kerrygold", "Kerrygold"), ("Weihenstephan", "Weihenstephan"),
                               ("Kaffee", "Mövenpick"), ("Dallmayr", "Dallmayr"), ("Melitta", "Melitta")] {
            try enterStoreSearch(query, in: app)
            let cards = storeSearchCards(named: brand, in: app)
            guard cards.firstMatch.waitForExistence(timeout: 8) else { continue }
            let visible = cards.allElementsBoundByIndex.filter { $0.isHittable && storeArticleID(from: $0) != nil }
            for card in visible.prefix(3) {
                let search = storeFrames(in: app)
                card.tap()
                guard close.waitForExistence(timeout: 10) else { continue }
                if price.waitForExistence(timeout: 8),
                   price.label.range(of: #"Grundpreis \d+[,.]\d+\s*€ pro (kg|l)\b"#,
                                     options: [.regularExpression, .caseInsensitive]) != nil,
                   price.label.contains("Stand "), !price.label.contains("Demo-Preis") {
                    settle(3)
                    attachStoreFrames(search, named: "04-Produktsuche")
                    if !app.frame.contains(price.frame) { _ = scrollTo(price, in: app, swipes: 2) }
                    #if targetEnvironment(simulator) && STORE_DUO_HINGE
                    if captureDuoDisplays || captureDuoDefaultPose || captureDuoInnerOnly {
                        revealDuoPriceDate(price, in: app)
                    }
                    #endif
                    attachStoreFrames(storeFrames(in: app), named: "05-Produktdetail-Grundpreis")
                    setOpenProductQuantity(1, in: app)
                    close.tap()
                    return
                }
                close.tap()
            }
        }
        throw StoreCaptureError.missingBrandedUnitPrice
    }

    @MainActor
    private func enterStoreSearch(_ query: String, in app: XCUIApplication) throws {
        let field = app.searchFields.firstMatch
        guard field.waitForExistence(timeout: 10) else { throw StoreCaptureError.missingSearch }
        focus(field)
        if let text = field.value as? String, text != field.placeholderValue {
            field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: text.count))
        }
        field.typeText(query + "\n")
        settle(3)
    }

    @MainActor
    private func captureStoreShopping(in app: XCUIApplication) throws {
        let start = app.buttons["list.startShopping"]
        if !start.exists { storeTab("Korb", in: app).tap() }
        guard scrollTo(start, in: app, swipes: 4) else { throw StoreCaptureError.missingShopping }
        start.tap()
        let done = app.buttons["shopping.done"]
        let rows = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "shopping.item."))
        guard done.waitForExistence(timeout: 20), rows.count >= 2 else { throw StoreCaptureError.missingShopping }
        let pricedRow = rows.matching(NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "€", "Stand ")).firstMatch
        guard pricedRow.waitForExistence(timeout: 8), scrollTo(pricedRow, in: app, swipes: 3) else {
            throw StoreCaptureError.missingShopping
        }
        if pricedRow.value as? String == "offen" { pricedRow.tap() }
        XCTAssertEqual(pricedRow.value as? String, "abgehakt")
        settle(3)
        attachStoreFrames(storeFrames(in: app, checkedItem: pricedRow), named: "06-Einkaufsmodus")
    }

    private typealias StoreFrame = (suffix: String, png: Data)

    @MainActor
    private func attachStoreFrames(_ frames: [StoreFrame], named name: String) {
        for frame in frames {
            let attachment = XCTAttachment(data: frame.png, uniformTypeIdentifier: "public.png")
            attachment.name = name + frame.suffix
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    @MainActor
    private func storeFrames(in app: XCUIApplication, checkedItem: XCUIElement? = nil) -> [StoreFrame] {
        #if targetEnvironment(simulator) && STORE_DUO_HINGE
        let displays: [(suffix: String, angle: CGFloat, width: Int, height: Int)] = [
            ("-Aussen", 0, 1398, 2034), ("-Innen", .pi, 2007, 2853),
        ]
        if captureDuoInnerOnly { return captureDuoInnerFrame(in: app) }
        if captureDuoDefaultPose {
            let deadline = Date().addingTimeInterval(20)
            repeat {
                let shot = XCUIScreen.main.screenshot().pngRepresentation
                if let display = displays.first(where: { isStoreFrame(shot, width: $0.width, height: $0.height) }) {
                    return [(display.suffix, shot)]
                }
                settle(1)
            } while Date() < deadline
            XCTFail("Der aktive Duo-Bildschirm lieferte kein natives Bild.")
            return []
        }
        if captureDuoDisplays, let hinge = XCUIDevice.shared.hinge {
            defer {
                hinge.angle = 0
                settle(2)
            }
            var frames: [StoreFrame] = []
            for display in displays {
                hinge.angle = display.angle
                settle(2)
                if let checkedItem {
                    XCTAssertTrue(checkedItem.waitForExistence(timeout: 10))
                    XCTAssertEqual(checkedItem.value as? String, "abgehakt", "Der Abhakstatus muss beim Displaywechsel erhalten bleiben.")
                }
                let deadline = Date().addingTimeInterval(15)
                repeat {
                    let shot = XCUIScreen.main.screenshot().pngRepresentation
                    if isStoreFrame(shot, width: display.width, height: display.height) {
                        frames.append((display.suffix, shot))
                        break
                    }
                    settle(1)
                } while Date() < deadline
                XCTAssertTrue(frames.contains(where: { $0.suffix == display.suffix }),
                              "Kein gerenderter Duo-Frame in \(display.width) × \(display.height).")
            }
            return frames
        }
        #endif
        return [("", app.screenshot().pngRepresentation)]
    }

    #if targetEnvironment(simulator) && STORE_DUO_HINGE
    @MainActor
    private func captureDuoInnerFrame(in app: XCUIApplication) -> [StoreFrame] {
        // Der Host erfasst den expliziten inneren Simulatordisplay-Port. XCTest bleibt in derselben Ansicht.
        let request = FileManager.default.temporaryDirectory.appendingPathComponent("korblo-duo-\(UUID().uuidString)")
        do {
            try Data().write(to: request.appendingPathExtension("request"), options: .atomic)
        } catch {
            XCTFail("Die native Aufnahmeanfrage konnte nicht gespeichert werden.")
            return []
        }
        let deadline = Date().addingTimeInterval(50)
        repeat {
            if let png = try? Data(contentsOf: request.appendingPathExtension("png")),
               isStoreFrame(png, width: 2007, height: 2853) {
                didCaptureDuoInner = true
                return [("-Innen", png)]
            }
            if FileManager.default.fileExists(atPath: request.appendingPathExtension("failed").path) { break }
            settle(0.3)
        } while Date() < deadline
        let window = app.windows.firstMatch
        if window.exists {
            let png = window.screenshot().pngRepresentation
            if isStoreFrame(png, width: 2007, height: 2853) {
                didCaptureDuoInner = true
                return [("-Innen", png)]
            }
        }
        XCTFail("Am geöffneten Duo ist kein natives Innenbild verfügbar. App-Fenster: \(app.frame).")
        return []
    }

    @MainActor
    private func revealDuoPriceDate(_ price: XCUIElement, in app: XCUIApplication) {
        let addToBasket = app.buttons["product.listAction"].firstMatch
        guard addToBasket.exists else { return }
        let overlap = price.frame.maxY - addToBasket.frame.minY + 15
        guard overlap >= 0 else { return }
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.65))
        let end = start.withOffset(CGVector(dx: 0, dy: -max(17, overlap + 8)))
        start.press(forDuration: 0.1, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0)
        settle(1)
    }

    @MainActor
    private func isStoreFrame(_ png: Data, width: Int, height: Int) -> Bool {
        guard png.count > 40_000, png.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]) else { return false }
        let dimensions = [16, 20].map { offset in
            png[offset..<(offset + 4)].reduce(0) { ($0 << 8) | Int($1) }
        }.sorted()
        return dimensions == [width, height]
    }
    #endif

    private enum StoreCaptureError: Error {
        case missingSearch, missingBrandedUnitPrice, missingShopping
    }

    @MainActor
    func testPublicProfileWithoutPurchases() {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light",
                               "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        app.launch()
        let tab = app.tabBars.buttons["Profil"]
        XCTAssertTrue(tab.waitForExistence(timeout: 30))
        tab.tap()
        let plus = app.buttons["profile.plus"]
        XCTAssertTrue(plus.waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["profile.language"].exists)
        attachScreenshot(of: app, named: "Kontrolle-Profil")
        plus.tap()
        XCTAssertTrue(app.buttons["plus.account"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["Bald verfügbar"].exists)
        XCTAssertFalse(app.descendants(matching: .any)["plus.openPhase"].firstMatch.exists)
        for id in ["plus.restore", "plus.manage", "plus.buy.plus_monat", "plus.buy.plus_jahr"] {
            XCTAssertFalse(app.buttons[id].exists)
        }
        attachScreenshot(of: app, named: "Kontrolle-Plus")
    }

    @MainActor
    func testEmailSignInOptions() throws {
        let app = XCUIApplication()
        // Live-Anmeldung mit derselben deutschen Ausgangssprache wie die Navigationstests.
        // Die Sprachvorschau folgt sonst der Sprache des Simulators oder der letzten Auswahl.
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "-korblo.language", "de",
                               "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        app.launch()
        let tab = app.tabBars.buttons["person"]
        guard tab.waitForExistence(timeout: 20) else {
            XCTFail("Der Profil-Tab fehlt.")
            return
        }
        XCTAssertEqual(tab.label, "Profil")
        tab.tap()
        let login = app.descendants(matching: .any)["profile.login"].firstMatch
        XCTAssertTrue(login.waitForExistence(timeout: 10))
        login.tap()
        let email = app.buttons["login.withEmail"]
        if !email.waitForExistence(timeout: 10),
           app.descendants(matching: .any)["login.unavailable"].firstMatch.exists {
            throw XCTSkip("Ohne Supabase-Konfiguration ist keine Anmeldung möglich.")
        }
        XCTAssertTrue(email.exists)
        email.tap()
        let toggle = app.buttons["login.switchMethod"]
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["login.sendCode"].exists)
        toggle.tap()
        XCTAssertTrue(app.secureTextFields["login.password"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["login.passwordSubmit"].isEnabled)
        XCTAssertFalse(app.buttons["login.sendCode"].exists)
        attachScreenshot(of: app, named: "Passwort-Anmeldung")
        toggle.tap()
        XCTAssertTrue(app.buttons["login.sendCode"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.secureTextFields["login.password"].exists)
    }

    /// Anmeldung mit Apple, Google und E-Mail (hell und dunkel), der E-Mail-Schritt und der Anfang der
    /// Google-Anmeldung im Anmeldefenster des Systems. Ohne Live-Werte zeigt die App „nicht verfügbar“.
    /// Geprüft wird nur, dass die Knöpfe da sind; was Google zeigt, hängt vom Netz ab.
    @MainActor
    func testLiveLogin() {
        for (appearance, name) in [("dark", "dunkel"), ("light", "hell")] {
            let app = XCUIApplication()
            app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=\(appearance)"]
            app.launch()
            let tab = app.tabBars.buttons["Profil"]
            guard tab.waitForExistence(timeout: 20) else { return }
            tab.tap()
            let login = app.descendants(matching: .any)["profile.login"].firstMatch
            guard login.waitForExistence(timeout: 10) else { return }
            login.tap()
            // Apples Knopf ist ein UIKit-Element; geprüft wird über die beiden SwiftUI-Knöpfe darunter.
            guard app.buttons["login.google"].waitForExistence(timeout: 10) else {
                attachScreenshot(of: app, named: "Live-Anmelden-ohne-Verbindung")
                return
            }
            XCTAssertTrue(app.buttons["login.withEmail"].exists)
            settle(1)
            attachScreenshot(of: app, named: "Live-Anmelden-\(name)")
            guard appearance == "light" else {
                app.terminate()
                continue
            }
            app.buttons["login.withEmail"].tap()
            settle(1)
            attachScreenshot(of: app, named: "Live-Anmelden-E-Mail")
            let other = app.buttons["login.otherMethod"]
            guard other.waitForExistence(timeout: 5) else { return }
            other.tap()
            let google = app.buttons["login.google"]
            guard google.waitForExistence(timeout: 5) else { return }
            google.tap()
            // iOS fragt zuerst, ob Korblo die Adresse von Supabase zum Anmelden verwenden darf.
            let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            let proceed = springboard.buttons.matching(NSPredicate(format:
                "label IN {'Continue', 'Fortfahren', 'Weiter'}")).firstMatch
            if proceed.waitForExistence(timeout: 10) {
                attachScreen(named: "Live-Anmelden-Google-Frage")
                proceed.tap()
            }
            settle(10)
            attachScreen(named: "Live-Anmelden-Google")
            app.terminate()
        }
    }

    @MainActor
    private func attachScreen(named name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// Reale Filialen bei 75382: die kompakte Fußzeile, die aufklappbare Adresse und ein Kartenmarker.
    @MainActor
    func testLiveCompactLocation() throws {
        executionTimeAllowance = 600
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("75382", in: app)
        let location = app.buttons["location.open"]
        XCTAssertTrue(location.waitForExistence(timeout: 10))
        location.tap()
        let field = app.textFields["location.postalCode"]
        XCTAssertTrue(field.waitForExistence(timeout: 8))
        XCTAssertEqual(field.value as? String, "75382")
        let radius = app.buttons["location.radius.5"]
        XCTAssertTrue(radius.waitForExistence(timeout: 8))
        radius.tap()
        XCTAssertTrue(radius.isSelected)

        let summary = app.buttons["location.map.summary"]
        XCTAssertTrue(summary.waitForExistence(timeout: 30))
        XCTAssertNotNil(summary.label.range(of: #"^[1-9][0-9]* Filiale(?:n)? · [1-9][0-9]* Kette(?:n)?$"#,
                                            options: .regularExpression))
        XCTAssertEqual(summary.value as? String, "Eingeklappt")
        XCTAssertTrue(app.staticTexts["location.map.attribution"].exists)
        let branches = app.descendants(matching: .any).matching(identifier: "location.map.branch")
        XCTAssertEqual(branches.count, 0)
        XCTAssertTrue(scrollTo(summary, in: app, swipes: 3))
        settle(2)
        attachScreenshot(of: app, named: "Standort-75382-5km-kompakt")

        summary.tap()
        let branch = branches.matching(NSPredicate(format: "label MATCHES %@", ".*[0-9]{5}.*")).firstMatch
        XCTAssertTrue(branch.waitForExistence(timeout: 8))
        XCTAssertEqual(summary.value as? String, "Ausgeklappt")
        XCTAssertTrue(scrollTo(branch, in: app, swipes: 3))
        XCTAssertTrue(branch.label.hasSuffix(" km") || branch.label.hasSuffix("unter 100 m"))
        attachScreenshot(of: app, named: "Standort-75382-5km-Filialliste")

        XCTAssertTrue(scrollTo(summary, in: app, upwards: false, swipes: 3))
        summary.tap()
        XCTAssertTrue(branch.waitForNonExistence(timeout: 5))
        let markers = app.buttons.matching(NSPredicate(
            format: "identifier BEGINSWITH %@ AND label MATCHES %@",
            "location.map.marker.", ".*[0-9]{5}.*"))
        let marker = try XCTUnwrap(markers.allElementsBoundByIndex.first(where: \.isHittable),
                                   "Keine Filiale mit Anschrift als einzelner Marker sichtbar")
        let address = marker.label.components(separatedBy: ", ").dropFirst().dropLast().joined(separator: ", ")
        XCTAssertFalse(address.isEmpty)
        marker.tap()
        let selected = app.descendants(matching: .any)["location.map.selected"].firstMatch
        XCTAssertTrue(selected.waitForExistence(timeout: 8))
        XCTAssertTrue(selected.label.contains(address))
        XCTAssertTrue(scrollTo(selected, in: app, swipes: 3))
        attachScreenshot(of: app, named: "Standort-75382-5km-Markeradresse")
    }

    /// Karte mit echten Filialen (70173, 5 km): Tipp auf eine Gruppe vergrößert, „Ganzer Umkreis“ holt den ganzen
    /// Umkreis zurück (Durchgang 13.12., Punkt 3).
    @MainActor
    func testLiveMapZoom() {
        executionTimeAllowance = 600
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        guard app.tabBars.buttons["Start"].waitForExistence(timeout: 20) else { return }
        setPostalCode("70173", in: app)
        settle(1.5)
        let location = app.buttons["location.open"]
        guard location.waitForExistence(timeout: 10) else { return }
        location.tap()
        guard app.buttons["location.map.summary"].waitForExistence(timeout: 30) else { return }
        settle(4)
        attachScreenshot(of: app, named: "Live-Karte-1-Umkreis")
        let whole = app.buttons["location.map.whole"]
        XCTAssertFalse(whole.exists)
        let group = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Filialen:")).firstMatch
        if group.waitForExistence(timeout: 5) {
            group.tap()
            settle(3)
            attachScreenshot(of: app, named: "Live-Karte-2-Gruppe")
            XCTAssertTrue(whole.waitForExistence(timeout: 5))
            whole.tap()
            settle(3)
            attachScreenshot(of: app, named: "Live-Karte-3-ganzer-Umkreis")
            XCTAssertTrue(whole.waitForNonExistence(timeout: 5))
        }
        app.buttons["Abbrechen"].tap()
    }

    /// Liest VoiceOver die Filialen auf der Karte vor? (Auftrag der Koordination vom 14.12.2026; Android blendet
    /// seine Karte für TalkBack aus, weil die Karten-Bibliothek die Marker nicht weitergibt.) XCTest sieht dieselben
    /// Bedienungshilfe-Elemente wie VoiceOver: Jede Kachel muss ein eigenes, antippbares Element sein, eine einzelne
    /// Filiale mit „Kette, Anschrift, Entfernung“, eine Gruppe mit „N Filialen: Ketten“, und alle Kacheln zusammen
    /// müssen alle Filialen der Zusammenfassung abdecken. Dazu die Prüfung der Bedienungshilfen von Xcode für die
    /// Elemente in der Karte.
    @MainActor
    func testLiveMapVoiceOver() throws {
        executionTimeAllowance = 600
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        setPostalCode("70173", in: app)
        settle(1.5)
        app.buttons["location.open"].tap()
        let summary = app.buttons["location.map.summary"]
        guard summary.waitForExistence(timeout: 30) else {
            XCTFail("Karte ohne Filialen (keine Zusammenfassung)")
            return
        }
        settle(4)
        attachScreenshot(of: app, named: "Live-Karte-VoiceOver")
        let map = app.descendants(matching: .any)["location.map"].firstMatch
        XCTAssertTrue(map.exists)
        let mapFrame = map.frame
        let total = Int(summary.label.prefix { $0.isNumber }) ?? 0
        XCTAssertGreaterThan(total, 0, summary.label)

        let singles = app.buttons.matching(NSPredicate(
            format: "label CONTAINS ', ' AND (label ENDSWITH ' km' OR label ENDSWITH 'unter 100 m')"))
            .allElementsBoundByIndex.filter { Self.isInside($0, mapFrame) }
        let groups = app.buttons.matching(NSPredicate(format: "label MATCHES '[0-9]+ Filialen: .+'"))
            .allElementsBoundByIndex.filter { Self.isInside($0, mapFrame) }
        let spoken = (singles + groups).map(\.label)
        let report = XCTAttachment(string: "Zusammenfassung: \(summary.label)\nKacheln (\(spoken.count)):\n"
            + spoken.joined(separator: "\n"))
        report.name = "Karte-VoiceOver-Texte"
        report.lifetime = .keepAlways
        add(report)

        XCTAssertFalse(spoken.isEmpty, "Keine Kachel der Karte ist für VoiceOver sichtbar")
        for tile in singles + groups {
            XCTAssertTrue(tile.isHittable, "Kachel nicht erreichbar: \(tile.label)")
        }
        for single in singles {
            XCTAssertGreaterThanOrEqual(single.label.components(separatedBy: ", ").count, 2, single.label)
        }
        let grouped = groups.compactMap { Int($0.label.prefix { $0.isNumber }) }.reduce(0, +)
        XCTAssertEqual(singles.count + grouped, total, "Kacheln decken nicht alle Filialen ab")

        try app.performAccessibilityAudit(for: [.sufficientElementDescription, .hitRegion]) { issue in
            // Nur Knöpfe in der Karte zählen (die Kacheln); Apples Hinweis „Rechtliche Informationen“ und der Rest
            // des Blatts bleiben außen vor.
            MainActor.assumeIsolated {
                guard let element = issue.element, element.exists, element.elementType == .button,
                      Self.isInside(element, mapFrame) else { return true }
                return false
            }
        }
        app.buttons["Abbrechen"].tap()
    }

    /// Mitte des Elements liegt in der Karte; Kacheln am Rand ragen mit ihrer Tippfläche etwas hinaus.
    @MainActor
    private static func isInside(_ element: XCUIElement, _ frame: CGRect) -> Bool {
        frame.contains(CGPoint(x: element.frame.midX, y: element.frame.midY))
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
        if app.buttons["location.map.summary"].waitForExistence(timeout: 20) {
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
        let summary = app.buttons["location.map.summary"]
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
        // Gleich nach der Eingabe meldet der CI-Simulator „Speichern“ oft noch als inaktiv (Lauf 49184108645: kein
        // Tipp, alle Startseiten-Bilder zeigten das Blatt; Lauf 49241452471: Warten auf „aktiv“ lief 10 s ins
        // Leere, der Tipp danach schloss das Blatt). Deshalb ohne Abfrage tippen und prüfen, dass das Blatt zu
        // ist; ein Tipp auf den noch inaktiven Knopf bewirkt nichts, dann wird nachgetippt.
        let save = app.buttons["location.save"]
        for _ in 0..<3 where field.exists {
            save.tap()
            _ = field.waitForNonExistence(timeout: 5)
        }
        XCTAssertFalse(field.exists, "Standort-Blatt ist nach „Speichern“ noch offen")
    }
}
