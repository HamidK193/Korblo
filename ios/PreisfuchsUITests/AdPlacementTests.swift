import XCTest

final class AdPlacementTests: XCTestCase {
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
