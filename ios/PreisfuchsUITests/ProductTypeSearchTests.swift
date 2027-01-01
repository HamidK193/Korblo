import XCTest

final class ProductTypeSearchTests: XCTestCase {
    @MainActor
    func testLiveCatalogProductTypes() {
        executionTimeAllowance = 600
        let app = launchLiveSearch(appearance: "light")

        let queries = [
            ("Wasser", "Wasser", ["cola", "limonade", "saft"]),
            ("Stilles Wasser", "Wasser-still", ["medium", "sprudel", "cola"]),
            ("Sprudelwasser", "Wasser-sprudel", ["naturelle", "aqua still", "cola"]),
            ("Katzenfutter", "Katzenfutter", ["hundefutter", "katzenstreu", "katzenklo"]),
            ("Gerolsteiner", "Marke", ["cola"]),
            ("3057640186158", "GTIN", [])
        ]
        for (term, screenshot, excluded) in queries {
            let clock = ContinuousClock()
            let start = clock.now
            submit(term, in: app)
            let rows = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "search.article."))
            let loaded = rows.firstMatch.waitForExistence(timeout: 25)
            print("Katalog-UI \(term): \(loaded ? "Server-Treffer" : "kein Server-Treffer") nach \(start.duration(to: clock.now))")
            attachScreenshot(of: app, named: "UX-v3-Live-\(screenshot)")
            XCTAssertTrue(loaded, "Katalogantwort für \(term) fehlt")
            XCTAssertFalse(app.staticTexts["catalog.failed"].exists)
            for row in rows.allElementsBoundByIndex.prefix(6) {
                for word in excluded {
                    XCTAssertFalse(row.label.localizedCaseInsensitiveContains(word), "Treffer für \(term): \(row.label)")
                }
            }
            if term == "3057640186158", loaded {
                XCTAssertEqual(rows.count, 1)
                XCTAssertTrue(rows.firstMatch.label.localizedCaseInsensitiveContains("Volvic"))
            }
            if loaded && (term == "Wasser" || term == "Katzenfutter") {
                let more = app.buttons["search.more.catalog"]
                let beforeScroll = rows.allElementsBoundByIndex.prefix(6).map(\.label)
                XCTAssertTrue(scrollTo(more, in: app, swipes: 4))
                XCTAssertEqual(rows.count, 6)
                let labels = beforeScroll + rows.allElementsBoundByIndex.prefix(6).map(\.label)
                let expected = term == "Wasser"
                    ? ["Still", "Medium", "Sprudel"]
                    : ["Nassfutter", "Trockenfutter", "Katzensnack", "Ergänzungsfutter"]
                for kind in expected {
                    let hasKindAndQuantity = labels.contains { label in
                        label.localizedCaseInsensitiveContains(kind)
                            && label.replacingOccurrences(of: "\u{00a0}", with: " ")
                                .range(of: #"\d\s*(?:kg|g|ml|l)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
                    }
                    XCTAssertTrue(hasKindAndQuantity, "Art und Packungsgröße fehlen für \(kind): \(labels)")
                }
                attachScreenshot(of: app, named: "UX-v3-Live-\(screenshot)-Art-und-Packung")
                if term == "Wasser" {
                    more.tap()
                    XCTAssertTrue(rows.count > 6)
                }
            } else if loaded {
                XCTAssertFalse(app.staticTexts["search.kinds"].exists, "Vorschläge bei präziser Suche nach \(term)")
            }
        }
    }

    @MainActor
    func testLiveSearchKindSuggestions() {
        let app = launchLiveSearch(appearance: "dark")
        let cases = [
            ("Wasser", "water_still", "Stilles Wasser", "Still"),
            ("Katzenfutter", "cat_wet", "Katzen-Nassfutter", "Nassfutter")
        ]
        for (term, kind, preciseTerm, label) in cases {
            submit(term, in: app)
            tapSuggestion(kind, for: term, in: app)
            expectRefinement(preciseTerm, label: label, in: app)
        }
    }

    @MainActor
    func testLiveChocolateSuggestions() {
        let app = launchLiveSearch(appearance: "light")
        submit("Schokolade & Riegel", in: app)
        tapSuggestion("chocolate_praline", for: "Schokolade & Riegel", in: app, expectsMore: false)
        expectRefinement("Pralinen", label: "Pralinen", in: app)
    }

    @MainActor
    func testLiveUnpricedHouseholdArticleEntersBasket() throws {
        executionTimeAllowance = 180
        let german = ["-korblo.language", "de", "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        let app = launchLiveSearch(appearance: "light", extra: german)
        // Der Artikel ist über sein öffentliches Katalogprodukt identifizierbar. Der Textpfad
        // fängt den Treffer auch dann auf, wenn die Preissuche keine Beobachtung hat.
        let id = "62EF2FF1-C8FD-5AA4-8613-4CC0B5C4DB25"
        submit("Essity Tempo Taschentücher", in: app)
        let result = app.buttons["search.article.\(id)"].firstMatch
        guard result.waitForExistence(timeout: 45) else {
            XCTFail("Der Preis- oder Katalogabruf für Essity Tempo ist nicht bis zum Artikel gelangt.")
            return
        }
        if app.buttons["search.openCatalog"].exists && !result.label.contains("Noch kein Preis") {
            throw XCTSkip("Für den Live-Testartikel liegt inzwischen eine Preisbeobachtung vor.")
        }
        XCTAssertTrue(result.label.contains("Noch kein Preis"))
        XCTAssertTrue(app.buttons["search.pricedOnly"].exists)
        let add = app.buttons["product.basket.\(id)"].firstMatch
        guard scrollTo(add, in: app, swipes: 3) else {
            XCTFail("Die Korb-Aktion des Katalogartikels fehlt.")
            return
        }
        if add.value as? String != "Im Korb" { add.tap() }
        app.tabBars.buttons["Korb"].tap()
        let basketRow = app.buttons["product.open.\(id)"].firstMatch
        XCTAssertTrue(scrollTo(basketRow, in: app, swipes: 5))
        XCTAssertTrue(basketRow.label.contains("Noch keine Preisbeobachtung"))
        attachScreenshot(of: app, named: "Korb-Tempo-ohne-Preis")
    }

    @MainActor
    private func launchLiveSearch(appearance: String, extra: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=\(appearance)"] + extra
        app.launch()
        let tab = app.tabBars.buttons["Suche"]
        XCTAssertTrue(tab.waitForExistence(timeout: 20))
        tab.tap()
        return app
    }

    @MainActor
    private func submit(_ term: String, in app: XCUIApplication) {
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 8))
        focus(field)
        if let previous = field.value as? String, previous != field.placeholderValue {
            field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: previous.count))
        }
        field.typeText(term + "\n")
    }

    @MainActor
    private func tapSuggestion(_ kind: String, for term: String, in app: XCUIApplication, expectsMore: Bool = true) {
        let rows = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "search.article."))
        XCTAssertTrue(rows.firstMatch.waitForExistence(timeout: 25), "Katalogtreffer für \(term) fehlen")
        let heading = app.staticTexts["search.kinds"]
        XCTAssertTrue(scrollTo(heading, in: app, swipes: 5), "Suchvorschläge für \(term) fehlen")
        let chip = app.buttons["search.kind.\(kind)"]
        guard scrollTo(chip, in: app, swipes: 2) else {
            XCTFail("Vorschlag \(kind) für \(term) ist nicht erreichbar")
            return
        }
        XCTAssertLessThanOrEqual(rows.count, 6)
        if expectsMore {
            XCTAssertTrue(app.buttons["search.more.catalog"].exists)
            XCTAssertEqual(rows.count, 6)
        }
        attachScreenshot(of: app, named: "UX-v3-Suchvorschläge-\(term)")
        chip.tap()
    }

    @MainActor
    private func expectRefinement(_ term: String, label: String, in app: XCUIApplication) {
        let field = app.searchFields.firstMatch
        let showsTerm = NSPredicate(format: "value == %@", term)
        XCTAssertTrue(field.waitForExistence(timeout: 8))
        wait(for: [XCTNSPredicateExpectation(predicate: showsTerm, object: field)], timeout: 8)
        let row = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@ AND label CONTAINS[c] %@",
                                                    "search.article.", label)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 25), "Passende Katalogtreffer für \(term) fehlen")
        XCTAssertFalse(app.staticTexts["search.kinds"].exists)
        XCTAssertFalse(app.staticTexts["catalog.failed"].exists)
        attachScreenshot(of: app, named: "UX-v3-Suche-präzisiert-\(term)")
    }
}
