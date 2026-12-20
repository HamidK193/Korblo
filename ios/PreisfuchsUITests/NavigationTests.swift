import XCTest

final class NavigationTests: XCTestCase {
    @MainActor
    func testFiveTabsSwitchAndBasketSharesOneTab() {
        let app = launchApp()
        for title in Self.tabTitles {
            let tab = app.tabBars.buttons[title]
            XCTAssertTrue(tab.waitForExistence(timeout: 5))
            tab.tap()
            XCTAssertTrue(tab.isSelected)
        }
        // „Liste“ heißt überall „Korb“ (docs/BRANDING.md).
        XCTAssertFalse(app.tabBars.buttons["Liste"].exists)
        app.tabBars.buttons["Korb"].tap()
        XCTAssertTrue(app.buttons["Einkauf"].waitForExistence(timeout: 5))
        let favorites = app.buttons["Favoriten"]
        favorites.tap()
        XCTAssertTrue(favorites.isSelected)
    }

    @MainActor
    func testAnonymousFirstBasketComparison() {
        let app = launchApp(onboarding: true)
        let searchAction = app.buttons["onboarding.search"]
        XCTAssertTrue(searchAction.waitForExistence(timeout: 5))
        searchAction.tap()
        let search = app.tabBars.buttons["Suche"]
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        XCTAssertTrue(search.isSelected)

        app.tabBars.buttons["Korb"].tap()
        let emptyAction = app.buttons["basket.empty.findProducts"]
        XCTAssertTrue(emptyAction.waitForExistence(timeout: 5))
        emptyAction.tap()
        XCTAssertTrue(search.isSelected)

        openMilk(in: app)
        setOpenProductQuantity(1, in: app)
        app.buttons["product.close"].tap()
        app.tabBars.buttons["Korb"].tap()
        let summary = app.descendants(matching: .any)["list.plan.summary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 5))
        XCTAssertTrue(summary.label.contains("1 von 1 Artikeln mit Preis"), summary.label)
        XCTAssertNotNil(summary.label.range(of: #"Stand \d{2}\.\d{2}\.\d{4}"#, options: .regularExpression))
    }

    /// Profil → Hilfe: „Korblo weiterempfehlen“ öffnet das Teilen des Systems (Auftrag A5, docs/MARKETING.md).
    /// Angetippt wird der Eintrag hier nicht, weil das Teilen-Blatt dem System gehört.
    @MainActor
    func testProfileOffersRecommend() {
        let app = launchApp()
        let tab = app.tabBars.buttons["Profil"]
        XCTAssertTrue(tab.waitForExistence(timeout: 5))
        tab.tap()
        let recommend = app.descendants(matching: .any)["profile.recommend"]
        XCTAssertTrue(scrollTo(recommend, in: app))
        XCTAssertTrue(recommend.label.contains("Korblo weiterempfehlen"))
    }

    @MainActor
    func testHomeLayoutAndScreenshot() {
        let app = launchApp()
        XCTAssertTrue(app.buttons["home.search"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["home.scanner"].exists)
        XCTAssertTrue(app.buttons["location.open"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["home.categories"].firstMatch.waitForExistence(timeout: 10))
        // Ohne Angebote zeigt die Startseite an derselben Stelle „Gerade beobachtet“.
        let offers = app.descendants(matching: .any)["home.offers"].firstMatch
        let observed = app.descendants(matching: .any)["home.observed"].firstMatch
        XCTAssertTrue(offers.waitForExistence(timeout: 5) || observed.exists)
        // Am Preis steht nur das Datum (AGENTS.md), kein „Stand:“ und kein „Beobachtet am“.
        for word in ["Stand:", "Beobachtet am"] {
            XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", word)).count, 0)
        }
        attachScreenshot(of: app, named: "S3-Start-Demo")
    }

    @MainActor
    func testHomeSearchFieldOpensSearchTab() {
        let app = launchApp()
        let search = app.buttons["home.search"]
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        XCTAssertTrue(app.tabBars.buttons["Suche"].isSelected)
        XCTAssertTrue(app.searchFields.firstMatch.waitForExistence(timeout: 5))
    }

    /// „In den Korb“ legt ein Stück hinein, die Produktseite bleibt offen und zeigt die Mengenwahl.
    @MainActor
    func testProductOpensMarketSheetAndAddsToBasket() {
        let app = launchApp()
        openMilk(in: app)
        XCTAssertTrue(app.staticTexts["Preise je Markt"].exists)
        setOpenProductQuantity(0, in: app)
        attachScreenshot(of: app, named: "S5-Produkt-Sheet-Demo")
        app.buttons["product.listAction"].tap()
        XCTAssertTrue(app.buttons["product.quantity.plus"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["product.quantity.value"].label, "1 im Korb")
        XCTAssertTrue(app.buttons["product.close"].exists)
        app.buttons["product.close"].tap()
        app.tabBars.buttons["Korb"].tap()
        XCTAssertTrue(scrollToElement(app.buttons["product.open.milk_15"], in: app))
        app.terminate()
        app.launch()
        app.tabBars.buttons["Korb"].tap()
        XCTAssertTrue(scrollToElement(app.buttons["product.open.milk_15"], in: app))
    }

    /// Bei Menge 1 ist das Minus ein Papierkorb und nimmt den Artikel aus dem Korb (wie Android und Web);
    /// ab Menge 2 verringert es nur die Menge.
    @MainActor
    func testMinusAtQuantityOneRemovesArticle() {
        let app = launchApp()
        openMilk(in: app)
        setOpenProductQuantity(1, in: app)
        app.buttons["product.close"].tap()
        app.tabBars.buttons["Korb"].tap()
        let minus = app.buttons["list.quantity.minus.milk_15"]
        let plus = app.buttons["list.quantity.plus.milk_15"]
        XCTAssertTrue(scrollToElement(minus, in: app))
        XCTAssertTrue(minus.label.hasSuffix("Aus dem Korb nehmen"), minus.label)
        plus.tap()
        settle(0.5)
        XCTAssertTrue(minus.label.hasSuffix("Menge verringern"), minus.label)
        minus.tap()
        settle(0.5)
        XCTAssertTrue(app.buttons["product.open.milk_15"].exists)
        XCTAssertTrue(minus.label.hasSuffix("Aus dem Korb nehmen"), minus.label)
        minus.tap()
        // Der Mengenwähler steht nur an Zeilen im Korb (die Karte unter „Aus deinen Favoriten“ hat keinen).
        XCTAssertTrue(minus.waitForNonExistence(timeout: 5))
    }

    /// „Korb leeren“ steht im Menü „…“ (UX v3, wie Android), leert ohne Rückfrage und bietet danach etwa
    /// 5 Sekunden „Rückgängig“ (Festlegung 13.12.2026 für alle Plattformen).
    @MainActor
    func testClearBasketWithoutQuestionAndUndo() {
        // Der CI-Simulator braucht für Bild und Prüfungen oft länger als 5 Sekunden.
        let app = launchApp(["--undo-seconds=20"])
        openMilk(in: app)
        setOpenProductQuantity(1, in: app)
        app.buttons["product.close"].tap()
        app.tabBars.buttons["Korb"].tap()
        let menu = app.buttons["list.menu"]
        let clear = app.buttons["Korb leeren"]
        XCTAssertTrue(menu.waitForExistence(timeout: 5))
        menu.tap()
        XCTAssertTrue(clear.waitForExistence(timeout: 3))
        attachScreenshot(of: app, named: "Korb-leeren-Knopf")
        clear.tap()
        let undo = app.buttons["undo.button"]
        XCTAssertTrue(undo.waitForExistence(timeout: 3))
        XCTAssertTrue(app.buttons["basket.empty.findProducts"].exists)
        attachScreenshot(of: app, named: "Korb-geleert-Rueckgaengig")
        undo.tap()
        XCTAssertTrue(scrollToElement(app.buttons["product.open.milk_15"], in: app))

        // Ohne „Rückgängig“ verschwindet die Leiste nach Ablauf der Frist, der Korb bleibt leer.
        menu.tap()
        XCTAssertTrue(clear.waitForExistence(timeout: 3))
        clear.tap()
        XCTAssertTrue(undo.waitForExistence(timeout: 3))
        XCTAssertTrue(undo.waitForNonExistence(timeout: 30))
        XCTAssertTrue(app.buttons["basket.empty.findProducts"].exists)
    }

    /// Über den Artikeln stehen Einkaufsmodus, Fortschritt und Marktvergleich; Zeilen können deshalb
    /// unter dem sichtbaren Bereich beginnen, wo SwiftUI sie noch nicht angelegt hat.
    @MainActor
    private func scrollToElement(_ element: XCUIElement, in app: XCUIApplication) -> Bool {
        if element.waitForExistence(timeout: 5) { return true }
        for _ in 0..<6 {
            app.swipeUp()
            if element.waitForExistence(timeout: 1) { return true }
        }
        return false
    }
}
