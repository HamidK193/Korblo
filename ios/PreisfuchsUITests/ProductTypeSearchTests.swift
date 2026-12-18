import XCTest

final class ProductTypeSearchTests: XCTestCase {
    @MainActor
    func testLiveCatalogProductTypes() {
        executionTimeAllowance = 600
        let app = XCUIApplication()
        app.launchArguments = ["--skip-intro", "--skip-onboarding", "--appearance=light"]
        app.launch()
        let tab = app.tabBars.buttons["Suche"]
        XCTAssertTrue(tab.waitForExistence(timeout: 20))
        tab.tap()

        let queries = [
            ("Wasser", "Wasser", ["cola", "limonade", "saft"]),
            ("Stilles Wasser", "Wasser-still", ["medium", "sprudel", "cola"]),
            ("Sprudelwasser", "Wasser-sprudel", ["naturelle", "aqua still", "cola"]),
            ("Katzenfutter", "Katzenfutter", ["hundefutter", "katzenstreu", "katzenklo"]),
            ("Gerolsteiner", "Marke", ["cola"]),
            ("3057640186158", "GTIN", [])
        ]
        for (term, screenshot, excluded) in queries {
            let field = app.searchFields.firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 8))
            focus(field)
            if let previous = field.value as? String, previous != field.placeholderValue {
                field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: previous.count))
            }

            let clock = ContinuousClock()
            let start = clock.now
            field.typeText(term + "\n")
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
            }
        }
    }
}
