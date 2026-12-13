import Foundation
import PreisfuchsDomain

/// Stand der Bitte um Bewertung auf dem Gerät (`ReviewPrompt`): Zahl der abgeschlossenen Einkäufe und Zeitpunkt
/// der letzten Anfrage. Mit Beispieldaten (UI-Tests, Bilder in CI) zählt die App mit, fragt aber nie.
struct ReviewPromptStore {
    static let storageKey = "korblo.reviewPrompt"

    let defaults: UserDefaults
    let isEnabled: Bool

    init(defaults: UserDefaults = .standard, isEnabled: Bool = !LaunchFlags.demoData) {
        self.defaults = defaults
        self.isEnabled = isEnabled
    }

    var prompt: ReviewPrompt {
        guard let data = defaults.data(forKey: Self.storageKey),
              let saved = try? JSONDecoder().decode(ReviewPrompt.self, from: data) else { return ReviewPrompt() }
        return saved
    }

    /// Zählt einen abgeschlossenen Einkauf.
    func recordTrip() {
        var updated = prompt
        updated.recordTrip()
        save(updated)
    }

    /// Darf die Abfrage des Systems jetzt ausgelöst werden?
    func shouldAsk(now: Date = .now) -> Bool {
        isEnabled && prompt.shouldAsk(now: now)
    }

    /// Merkt sich, dass die Abfrage ausgelöst wurde.
    func recordRequest(at now: Date = .now) {
        var updated = prompt
        updated.recordRequest(at: now)
        save(updated)
    }

    private func save(_ prompt: ReviewPrompt) {
        guard let data = try? JSONEncoder().encode(prompt) else { return }
        defaults.set(data, forKey: Self.storageKey)
    }
}
