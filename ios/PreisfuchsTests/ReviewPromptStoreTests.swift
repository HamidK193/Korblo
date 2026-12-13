import Foundation
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Bitte um Bewertung und Weiterempfehlen")
struct ReviewPromptStoreTests {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    @Test("Ab dem zweiten abgeschlossenen Einkauf darf gefragt werden; danach ist ein Drittel Jahr Ruhe")
    func asksAfterSecondTripAndKeepsDistance() throws {
        let suite = "review-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ReviewPromptStore(defaults: defaults, isEnabled: true)
        #expect(!store.shouldAsk(now: start))
        store.recordTrip()
        #expect(!store.shouldAsk(now: start))
        store.recordTrip()
        #expect(store.shouldAsk(now: start))
        store.recordRequest(at: start)
        #expect(!store.shouldAsk(now: start.addingTimeInterval(121 * 86_400)))
        #expect(store.shouldAsk(now: start.addingTimeInterval(122 * 86_400)))
        // Der Stand überlebt einen Neustart der App.
        let reopened = ReviewPromptStore(defaults: defaults, isEnabled: true)
        #expect(reopened.prompt == ReviewPrompt(completedTrips: 2, lastRequest: start))
    }

    @Test("Mit Beispieldaten zählt die App mit, fragt aber nie")
    func neverAsksWithDemoData() throws {
        let suite = "review-demo-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = ReviewPromptStore(defaults: defaults, isEnabled: false)
        for _ in 0..<3 { store.recordTrip() }
        #expect(store.prompt.completedTrips == 3)
        #expect(!store.shouldAsk(now: start))
    }

    @Test("Weiterempfehlen teilt den vereinbarten Satz mit dem Link zur Website")
    func recommendText() {
        #expect(Wording.recommend == "Korblo weiterempfehlen")
        #expect(Wording.recommendText
            == "Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de")
        #expect(!Wording.recommendText.contains("in deiner Nähe"))
    }
}
