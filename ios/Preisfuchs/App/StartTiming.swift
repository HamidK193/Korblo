import Foundation
import Observation

/// Messung für den UI-Test der Ladezeit (`--measure-start`, `LiveScreenshotTests.testLiveStartTiming`): Sekunden vom
/// Start der App bis zur ersten Reihe von Start mit geladenen Bildern, und woher die Reihe kam.
@MainActor @Observable
final class StartTiming {
    static let shared = StartTiming()

    @ObservationIgnored private var launchedAt = Date()
    private(set) var seconds: Double?
    private(set) var source = ""

    /// Beim Start der App (`PreisfuchsApp.init`).
    static func markLaunch() {
        shared.launchedAt = Date()
    }

    /// Nur die erste Reihe zählt.
    func markRowsShown(source: String) {
        guard seconds == nil else { return }
        seconds = Date().timeIntervalSince(launchedAt)
        self.source = source
    }
}
