import XCTest

extension XCTestCase {
    @MainActor
    func openIPadTab(_ title: String, in app: XCUIApplication) throws {
        let dedicated = [app.tabBars.buttons[title].firstMatch, app.toolbars.buttons[title].firstMatch]
        let candidates = app.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@ OR label BEGINSWITH %@",
                                                           title, "\(title),", "\(title) "))
        let deadline = Date().addingTimeInterval(10)
        repeat {
            if let tab = dedicated.first(where: { $0.exists && $0.isHittable }) {
                tab.tap()
                return
            }
            // Native iPad-Tabs können in der Hierarchie als Knöpfe mit Badge-Text erscheinen.
            let visible = candidates.allElementsBoundByIndex.filter {
                $0.exists && $0.isHittable && $0.frame.midY < app.frame.minY + 120
                    && $0.identifier != "basket.title"
            }
            if visible.count == 1 {
                visible[0].tap()
                return
            }
            settle(0.3)
        } while Date() < deadline
        throw IPadTabUnavailable(title: title)
    }
}

private struct IPadTabUnavailable: Error {
    let title: String
}
