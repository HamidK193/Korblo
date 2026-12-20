import XCTest

final class BasketUXTests: XCTestCase {
    @MainActor
    func testPriceModesAndShoppingGroups() {
        let app = launchApp(["--appearance=light"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Preisvergleich", in: app)

        // Demo: Es gibt keinen Laden für alle drei Artikel. Lidl hat Butter und Bananen, Aldi die Nudeln.
        addDemoProduct("butter", id: "butter_250", in: app)
        addDemoProduct("bananen", id: "bananas_1kg", in: app)
        addDemoProduct("nudeln", id: "pasta_500", in: app)
        basket.tap()
        let summary = app.descendants(matching: .any)["list.plan.summary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 8))
        XCTAssertTrue(summary.label.contains("4,07"), summary.label)
        XCTAssertTrue(summary.label.contains("Lidl + Aldi"), summary.label)
        attachScreenshot(of: app, named: "Korb-Preis-je-Artikel")

        app.buttons["list.plan.single"].tap()
        XCTAssertTrue(summary.label.contains("Teilsumme (2 von 3 Artikeln)"), summary.label)
        XCTAssertTrue(summary.label.contains("Kein Laden mit Preisen für alle Artikel"), summary.label)
        attachScreenshot(of: app, named: "Korb-Ein-Laden-Teilsumme")

        app.buttons["list.plan.cheapest"].tap()
        XCTAssertTrue(summary.label.contains("4,07"), summary.label)
        let start = app.buttons["list.startShopping"]
        XCTAssertTrue(scrollTo(start, in: app, swipes: 3))
        start.tap()
        let progress = app.staticTexts["shopping.progress"]
        XCTAssertTrue(progress.waitForExistence(timeout: 8))
        XCTAssertTrue(progress.label.contains("4,07"), progress.label)
        XCTAssertTrue(scrollTo(app.buttons["shopping.item.pasta_500"], in: app, swipes: 4))
        XCTAssertTrue(app.descendants(matching: .any)["shopping.store.aldi"].firstMatch.exists)
        attachScreenshot(of: app, named: "Einkaufsmodus-Preis-je-Artikel")
        app.buttons["shopping.close"].tap()
        XCTAssertTrue(scrollTo(app.buttons["product.open.bananas_1kg"], in: app, swipes: 5))
        attachScreenshot(of: app, named: "Korb-Produktzeilen")
    }

    @MainActor
    func testCardBasketActionAndProductDetailsAreSeparate() {
        let app = launchApp(["--appearance=light"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Kartentest", in: app)
        app.tabBars.buttons["Start"].tap()

        let addButton = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "product.basket.")).firstMatch
        XCTAssertTrue(scrollTo(addButton, in: app, swipes: 5))
        XCTAssertTrue(addButton.label.contains("in den Korb legen"))
        XCTAssertGreaterThanOrEqual(addButton.frame.height, 44)
        let id = String(addButton.identifier.dropFirst("product.basket.".count))
        attachScreenshot(of: app, named: "Karte-In-den-Korb")
        addButton.tap()

        let basketButton = app.buttons["product.basket.\(id)"].firstMatch
        XCTAssertTrue(scrollTo(basketButton, in: app, swipes: 3))
        XCTAssertTrue(waitForLabel(of: basketButton, endingWith: "1 im Korb, Menge ändern"), basketButton.label)
        XCTAssertFalse(app.buttons["product.close"].exists)
        let product = app.buttons["product.open.\(id)"].firstMatch
        XCTAssertTrue(scrollTo(product, in: app, upwards: false, swipes: 3))
        product.tap()
        XCTAssertTrue(app.buttons["product.close"].waitForExistence(timeout: 8))
    }

    /// Eckknopf der Kachel (docs/UX_V3_EINFACH.md, „Produktkarte und Produktseite“): Er sitzt mittig auf der
    /// Oberkante, 10 pt vor der rechten Kartenkante. Ein Tipp legt ein Stück in den Korb und zeigt den Haken, ohne
    /// die Produktseite zu öffnen. Die Produktseite stellt die Menge ein, danach zeigt der Knopf die Zahl. Ein Tipp
    /// auf den roten Knopf öffnet wieder die Produktseite. Die Beispieldaten haben keine Angebote; das Raster der
    /// Kategorie „Milch, Molkerei & Eier“ zeigt Milch und Butter (Angebote mit echten Daten:
    /// `LiveScreenshotTests.testLiveOfferCornerButton`).
    @MainActor
    func testCornerButtonAndQuantityOnProductPage() {
        let app = launchApp(["--appearance=light"])
        let basket = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basket.waitForExistence(timeout: 20))
        basket.tap()
        createBasket("Eckknopf", in: app)
        openDairyTiles(in: app)

        let corner = app.buttons["product.basket.milk_15"].firstMatch
        let card = app.buttons["product.open.milk_15"].firstMatch
        XCTAssertTrue(corner.waitForExistence(timeout: 8))
        settle(0.6)
        XCTAssertTrue(corner.label.hasSuffix("in den Korb legen"), corner.label)
        XCTAssertEqual(corner.frame.width, 44, accuracy: 1)
        XCTAssertEqual(corner.frame.height, 44, accuracy: 1)
        XCTAssertEqual(corner.frame.midY, card.frame.minY, accuracy: 2)
        XCTAssertEqual(card.frame.maxX - corner.frame.maxX, 10, accuracy: 2)
        corner.tap()
        XCTAssertTrue(waitForLabel(of: corner, endingWith: "1 im Korb, Menge ändern"), corner.label)
        XCTAssertFalse(app.buttons["product.close"].exists)
        settle(0.8)
        attachScreenshot(of: app, named: "Eckknopf-Kacheln-Haken-hell")

        // Tipp auf die Karte: Produktseite mit Mengenwahl, „+“ erhöht auf 2.
        card.tap()
        let plus = app.buttons["product.quantity.plus"]
        let minus = app.buttons["product.quantity.minus"]
        let value = app.staticTexts["product.quantity.value"]
        XCTAssertTrue(plus.waitForExistence(timeout: 8))
        XCTAssertEqual(value.label, "1 im Korb")
        XCTAssertGreaterThanOrEqual(plus.frame.height, 44)
        XCTAssertGreaterThanOrEqual(minus.frame.height, 44)
        XCTAssertTrue(minus.label.hasSuffix("Aus dem Korb nehmen"), minus.label)
        plus.tap()
        XCTAssertTrue(waitForLabel(of: value, endingWith: "2 im Korb"), value.label)
        XCTAssertTrue(minus.label.hasSuffix("Menge verringern"), minus.label)
        settle(0.6)
        attachScreenshot(of: app, named: "Eckknopf-Produktseite-Menge-hell")
        app.buttons["product.close"].tap()
        XCTAssertTrue(waitForLabel(of: corner, endingWith: "2 im Korb, Menge ändern"), corner.label)
        settle(0.8)
        attachScreenshot(of: app, named: "Eckknopf-Kacheln-Menge-hell")

        // Der rote Knopf öffnet die Produktseite. „−“ bei Menge 1 nimmt den Artikel heraus, die Seite bleibt offen
        // und bietet wieder „In den Korb“.
        corner.tap()
        XCTAssertTrue(plus.waitForExistence(timeout: 8))
        XCTAssertEqual(value.label, "2 im Korb")
        minus.tap()
        XCTAssertTrue(waitForLabel(of: value, endingWith: "1 im Korb"), value.label)
        minus.tap()
        let add = app.buttons["product.listAction"]
        XCTAssertTrue(add.waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["product.close"].exists)
        add.tap()
        XCTAssertTrue(plus.waitForExistence(timeout: 5))
        plus.tap()
        XCTAssertTrue(waitForLabel(of: value, endingWith: "2 im Korb"), value.label)
        app.buttons["product.close"].tap()

        let butter = app.buttons["product.basket.butter_250"].firstMatch
        XCTAssertTrue(butter.waitForExistence(timeout: 5))
        butter.tap()
        XCTAssertTrue(waitForLabel(of: butter, endingWith: "1 im Korb, Menge ändern"), butter.label)
        app.terminate()

        let dark = launchApp(["--appearance=dark"])
        XCTAssertTrue(dark.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        openDairyTiles(in: dark)
        XCTAssertTrue(dark.buttons["product.basket.milk_15"].firstMatch.waitForExistence(timeout: 8))
        settle(1)
        attachScreenshot(of: dark, named: "Eckknopf-Kacheln-dunkel")
        dark.buttons["product.open.milk_15"].firstMatch.tap()
        XCTAssertTrue(dark.buttons["product.quantity.plus"].waitForExistence(timeout: 8))
        settle(0.8)
        attachScreenshot(of: dark, named: "Eckknopf-Produktseite-Menge-dunkel")
    }

    @MainActor
    func testNamedBasketsAndAppearance() {
        let app = launchApp(["--appearance=light"])
        XCTAssertTrue(app.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        settle(3)
        fillBasket(in: app)
        attachScreenshot(of: app, named: "UX-v3-Start-hell")

        app.tabBars.buttons["Korb"].tap()
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(menu.waitForExistence(timeout: 10))
        attachScreenshot(of: app, named: "UX-v3-Korb-hell")
        openManagement(in: app)
        let create = app.buttons["basket.create"]
        XCTAssertTrue(create.waitForExistence(timeout: 5))
        create.tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText("Wochenende")
        app.alerts.buttons["Speichern"].tap()
        let weekend = basketOverviewRow(named: "Wochenende", in: app)
        XCTAssertTrue(weekend.waitForExistence(timeout: 8))
        attachScreenshot(of: app, named: "UX-v3-Koerbe-hell")
        app.terminate()

        let dark = launchApp(["--appearance=dark"])
        XCTAssertTrue(dark.tabBars.buttons["Start"].waitForExistence(timeout: 20))
        attachScreenshot(of: dark, named: "UX-v3-Start-dunkel")
        dark.tabBars.buttons["Korb"].tap()
        XCTAssertTrue(dark.buttons["basket.title"].waitForExistence(timeout: 5))
        XCTAssertEqual(dark.buttons["basket.title"].label, "Wochenende")
        attachScreenshot(of: dark, named: "UX-v3-Korb-dunkel")
        dark.tabBars.buttons["Suche"].tap()
        XCTAssertTrue(dark.searchFields.firstMatch.waitForExistence(timeout: 5))
        attachScreenshot(of: dark, named: "UX-v3-Suche-dunkel")
    }

    @MainActor
    func testBasketHeaderAtStandardText() {
        let app = launchApp(["--tab=Korb", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryL"])
        let title = app.buttons["basket.title"]
        let share = app.buttons["list.share"]
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(title.waitForExistence(timeout: 20))
        XCTAssertTrue(title.isHittable)
        XCTAssertTrue(share.isHittable)
        XCTAssertTrue(menu.isHittable)
        XCTAssertFalse(app.buttons["Körbe verwalten"].exists)
        XCTAssertEqual(title.frame.midY, share.frame.midY, accuracy: 3)
        XCTAssertEqual(share.frame.midY, menu.frame.midY, accuracy: 3)
        XCTAssertLessThan(title.frame.maxX, share.frame.minX)
        openManagement(in: app)
    }

    @MainActor
    func testBasketOverviewFromBasketAndProfileAtLargeText() {
        let app = launchApp(["--tab=Korb", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        let title = app.buttons["basket.title"]
        let share = app.buttons["list.share"]
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(title.waitForExistence(timeout: 20))
        XCTAssertTrue(title.isHittable)
        XCTAssertTrue(share.isHittable)
        XCTAssertTrue(menu.isHittable)
        XCTAssertFalse(app.buttons["Körbe verwalten"].exists)
        XCTAssertLessThan(title.frame.maxY, share.frame.minY)
        XCTAssertEqual(share.frame.midY, menu.frame.midY, accuracy: 3)
        createBasket("Proviant", in: app)
        createBasket("Wochenmarkt", in: app)

        app.tabBars.buttons["Profil"].tap()
        let entry = app.buttons["profile.baskets"]
        XCTAssertTrue(scrollTo(entry, in: app))
        entry.tap()
        let previous = basketOverviewRow(named: "Proviant", in: app)
        let current = basketOverviewRow(named: "Wochenmarkt", in: app)
        XCTAssertTrue(previous.waitForExistence(timeout: 8))
        XCTAssertEqual(previous.value as? String, "0 Artikel")
        XCTAssertTrue(current.isSelected)
        attachScreenshot(of: app, named: "Koerbe-vom-Profil-grosse-Schrift")
        previous.tap()

        XCTAssertTrue(app.tabBars.buttons["Korb"].isSelected)
        XCTAssertEqual(title.label, "Proviant")
        title.tap()
        XCTAssertTrue(basketOverviewRow(named: "Proviant", in: app).waitForExistence(timeout: 5))
        XCTAssertTrue(basketOverviewRow(named: "Proviant", in: app).isSelected)
        let join = app.buttons["basket.join"]
        XCTAssertTrue(scrollTo(join, in: app))
        join.tap()
        XCTAssertTrue(app.buttons["groups.login"].waitForExistence(timeout: 8))
    }

    @MainActor
    func testCreateAndSwitchGroupBasketsAtLargeText() {
        let app = launchApp(["--tab=Korb", "--group-basket-fixture",
                             "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])
        let picker = app.buttons["basket.title"]
        XCTAssertTrue(waitForLabel(of: picker, endingWith: "Eigene", timeout: 20))
        picker.tap()
        let weekly = basketOverviewRow(named: "Wochenkorb", in: app)
        XCTAssertTrue(scrollTo(weekly, in: app))
        weekly.tap()
        XCTAssertTrue(waitForLabel(of: picker, endingWith: "Wochenkorb", timeout: 8))

        picker.tap()
        let create = app.buttons["Neuer Korb in Familie"]
        XCTAssertTrue(scrollTo(create, in: app))
        attachScreenshot(of: app, named: "Korbwechsel-leere-Gruppe")
        create.tap()
        XCTAssertEqual(app.staticTexts["group.basket.target"].label, "Gruppe Familie")
        let name = app.textFields["group.basket.name"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText("Vorratskorb")
        let submit = app.buttons["group.basket.submit"]
        XCTAssertTrue(scrollTo(submit, in: app))
        submit.tap()
        XCTAssertTrue(waitForLabel(of: picker, endingWith: "Vorratskorb", timeout: 10))
        XCTAssertEqual(picker.value as? String, "Gruppe Familie")
        attachScreenshot(of: app, named: "Neuer-Gruppenkorb-offen")

        picker.tap()
        XCTAssertTrue(scrollTo(weekly, in: app))
        weekly.tap()
        XCTAssertTrue(waitForLabel(of: picker, endingWith: "Wochenkorb", timeout: 8))
        picker.tap()
        let pantry = basketOverviewRow(named: "Vorratskorb", in: app)
        XCTAssertTrue(scrollTo(pantry, in: app))
        pantry.tap()
        XCTAssertTrue(waitForLabel(of: picker, endingWith: "Vorratskorb", timeout: 8))
        XCTAssertEqual(picker.value as? String, "Gruppe Familie")
    }

    @MainActor
    func testCopyPreservesSavedBasketAfterShopping() {
        let app = launchApp(["--appearance=light"])
        let basketTab = app.tabBars.buttons["Korb"]
        XCTAssertTrue(basketTab.waitForExistence(timeout: 20))
        basketTab.tap()
        let menu = app.buttons["list.menu"]
        XCTAssertTrue(menu.waitForExistence(timeout: 8))
        openManagement(in: app)
        app.buttons["basket.create"].tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText("Montagskorb")
        app.alerts.buttons["Speichern"].tap()
        XCTAssertTrue(basketOverviewRow(named: "Montagskorb", in: app).waitForExistence(timeout: 8))
        app.buttons["Schließen"].tap()

        openMilk(in: app)
        setOpenProductQuantity(1, in: app)
        app.buttons["product.close"].tap()
        basketTab.tap()
        menu.tap()
        let copy = app.buttons["list.menu.copyForShopping"]
        XCTAssertTrue(copy.waitForExistence(timeout: 5))
        attachScreenshot(of: app, named: "UX-v3-Korb-fuer-Einkauf-kopieren")
        copy.tap()
        let title = app.buttons["basket.title"]
        XCTAssertEqual(title.label, "Montagskorb (Einkauf)")
        let buy = app.buttons["list.startShopping"]
        XCTAssertTrue(scrollTo(buy, in: app, swipes: 3))
        buy.tap()
        let milk = app.buttons["shopping.item.milk_15"]
        XCTAssertTrue(milk.waitForExistence(timeout: 8))
        XCTAssertEqual(milk.value as? String, "offen")
        milk.tap()
        app.buttons["shopping.done"].tap()
        XCTAssertTrue(app.buttons["shopping.done.empty"].waitForExistence(timeout: 8))
        app.buttons["shopping.done.empty"].tap()
        let remove = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@ AND NOT label BEGINSWITH %@",
                                                       "Artikel entfernen", "Nur")).firstMatch
        XCTAssertTrue(remove.waitForExistence(timeout: 5))
        remove.tap()
        XCTAssertTrue(app.buttons["basket.empty.findProducts"].waitForExistence(timeout: 8))

        openManagement(in: app)
        let saved = basketOverviewRow(named: "Montagskorb", in: app)
        XCTAssertTrue(saved.waitForExistence(timeout: 8))
        saved.tap()
        XCTAssertTrue(title.waitForExistence(timeout: 8))
        XCTAssertEqual(title.label, "Montagskorb")
        XCTAssertTrue(scrollTo(app.buttons["product.open.milk_15"], in: app, swipes: 4))
        menu.tap()
        XCTAssertTrue(copy.waitForExistence(timeout: 5))
        copy.tap()
        XCTAssertEqual(title.label, "Montagskorb (Einkauf 2)")
        XCTAssertTrue(scrollTo(app.buttons["product.open.milk_15"], in: app, swipes: 4))
        attachScreenshot(of: app, named: "UX-v3-Montagskorb-erneut-kopiert")
    }

    @MainActor
    private func openManagement(in app: XCUIApplication) {
        let title = app.buttons["basket.title"]
        XCTAssertTrue(title.waitForExistence(timeout: 5))
        title.tap()
        XCTAssertTrue(app.buttons["basket.create"].waitForExistence(timeout: 5))
    }

    @MainActor
    private func createBasket(_ title: String, in app: XCUIApplication) {
        openManagement(in: app)
        app.buttons["basket.create"].tap()
        let name = app.alerts.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        focus(name)
        name.typeText(title)
        app.alerts.buttons["Speichern"].tap()
        XCTAssertTrue(basketOverviewRow(named: title, in: app).waitForExistence(timeout: 8))
        app.buttons["Schließen"].tap()
    }

    /// Start → Kategorie „Milch, Molkerei & Eier“ (Milch und Butter der Beispieldaten) als Kacheln.
    @MainActor
    private func openDairyTiles(in app: XCUIApplication) {
        app.tabBars.buttons["Start"].tap()
        let category = app.buttons["home.category.molkerei-eier"]
        XCTAssertTrue(category.waitForExistence(timeout: 10))
        XCTAssertTrue(scrollTo(category, in: app, swipes: 4))
        category.tap()
        showTiles(in: app)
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
