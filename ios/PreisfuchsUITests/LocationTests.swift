import XCTest

final class LocationTests: XCTestCase {
    @MainActor
    func testExactlyFiveDigitsSaveAndSurviveRelaunch() {
        let app = launchApp()
        let location = app.buttons["location.open"]
        XCTAssertTrue(location.waitForExistence(timeout: 5))
        location.tap()
        let postalCode = app.textFields["location.postalCode"]
        XCTAssertTrue(postalCode.waitForExistence(timeout: 5))
        // Ein leeres Feld meldet den Platzhalter als Wert; nur eine gespeicherte PLZ (Ziffern) wird gelöscht.
        let oldValue = postalCode.value as? String ?? ""
        focus(postalCode)
        if !oldValue.isEmpty, oldValue.allSatisfy(\.isNumber) {
            postalCode.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: oldValue.count))
        }
        postalCode.typeText("1234")
        let save = app.buttons["location.save"]
        XCTAssertFalse(save.isEnabled)
        postalCode.typeText("56")
        XCTAssertFalse(save.isEnabled)
        postalCode.typeText(XCUIKeyboardKey.delete.rawValue)
        XCTAssertTrue(save.isEnabled)
        save.tap()
        app.terminate()
        app.launch()
        XCTAssertTrue(location.waitForExistence(timeout: 5))
        location.tap()
        XCTAssertTrue(postalCode.waitForExistence(timeout: 5))
        XCTAssertEqual(postalCode.value as? String, "12345")
        let clear = app.buttons["location.clear"]
        XCTAssertTrue(clear.waitForExistence(timeout: 5))
        clear.tap()
        XCTAssertTrue(postalCode.waitForNonExistence(timeout: 5))
        location.tap()
        XCTAssertTrue(postalCode.waitForExistence(timeout: 5))
        XCTAssertFalse((postalCode.value as? String ?? "").contains("12345"))
        XCTAssertFalse(clear.exists)
    }
}
