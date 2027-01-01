import XCTest

final class AdPlacementTests: XCTestCase {
    @MainActor
    func testOfferFeedPreviewStaysBetweenProductsInBothLayouts() {
        let app = launchApp(["--preview-offer-feed-ad", "--tab=Angebote"])
        showTiles(in: app)
        XCTAssertEqual(app.staticTexts["offers.count"].label, "10 Angebote")
        assertOfferFeedLocation(in: app)

        let toggle = app.buttons["results.layout"]
        XCTAssertTrue(scrollTo(toggle, in: app, upwards: false))
        toggle.tap()
        XCTAssertEqual(toggle.label, "Als Kacheln zeigen")
        XCTAssertEqual(app.staticTexts["offers.count"].label, "10 Angebote")
        assertOfferFeedLocation(in: app)
    }

    @MainActor
    private func assertOfferFeedLocation(in app: XCUIApplication) {
        let label = app.staticTexts["offers.ad.label"].firstMatch
        let priorProduct = app.buttons["product.open.test-offer-8"].firstMatch
        let followingProduct = app.buttons["product.open.test-offer-9"].firstMatch
        XCTAssertTrue(scrollTo(label, in: app))
        XCTAssertEqual(label.label, "Testanzeige")
        XCTAssertEqual(app.staticTexts.matching(identifier: "offers.ad.label").count, 1)
        XCTAssertTrue(scrollTo(followingProduct, in: app))
        XCTAssertTrue(priorProduct.exists)
        XCTAssertLessThan(priorProduct.frame.midY, label.frame.midY)
        XCTAssertLessThan(label.frame.midY, followingProduct.frame.midY)
        XCTAssertTrue(app.descendants(matching: .any)["offers.ad.report"].firstMatch.exists)
    }

    @MainActor
    func testPreviewSlotIsLabeledAndOutsideThePriceList() {
        let app = launchApp(["--preview-ad-slot"])
        XCTAssertTrue(app.staticTexts["ad.label"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["ad.label"].label, "Anzeige")

        openMilk(in: app)
        let priceList = app.descendants(matching: .any)["product.priceList"].firstMatch
        XCTAssertTrue(priceList.waitForExistence(timeout: 5))
        XCTAssertFalse(priceList.descendants(matching: .any)["ad.slot"].exists)
        XCTAssertFalse(priceList.staticTexts["Anzeige"].exists)
    }

    @MainActor
    func testPreviewSlotLeavesObservationOrderUnchanged() {
        let app = launchApp()
        openMilk(in: app)
        let withoutSlot = observationIDs(in: app)
        XCTAssertFalse(withoutSlot.isEmpty)
        app.terminate()

        app.launchArguments = Self.launchArguments(["--preview-ad-slot"])
        app.launch()
        XCTAssertTrue(app.staticTexts["ad.label"].waitForExistence(timeout: 5))
        openMilk(in: app)
        XCTAssertEqual(observationIDs(in: app), withoutSlot)
    }

    @MainActor
    private func observationIDs(in app: XCUIApplication) -> [String] {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "identifier BEGINSWITH %@", "observation."))
            .allElementsBoundByIndex
            .sorted { $0.frame.minY < $1.frame.minY }
            .map(\.identifier)
    }
}
