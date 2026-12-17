import Foundation
import Testing
@testable import Preisfuchs

/// Suche nach UX v3 (docs/UX_V3_EINFACH.md „Suche“): „Zuletzt gesucht“ mit Löschen-x je Eintrag, höchstens fünf
/// sichtbar; sechs Kategorie-Kacheln in Markt-Reihenfolge, „Sonstiges“ zuletzt; je Treffergruppe zuerst sechs.
@Suite("Suche nach UX v3")
struct SucheUXv3Tests {
    @Test("Ein Eintrag aus „Zuletzt gesucht“ lässt sich einzeln löschen und bleibt gelöscht")
    @MainActor
    func removeRecentSearch() async throws {
        let suite = "suche-uxv3-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        for term in ["milch", "butter", "brot"] {
            model.searchText = term
            model.rememberSearch()
        }
        #expect(model.searchHistory == ["brot", "butter", "milch"])
        model.removeSearch("butter")
        #expect(model.searchHistory == ["brot", "milch"])
        #expect(PriceListModel(environment: .demo, defaults: defaults).searchHistory == ["brot", "milch"])
        #expect(SearchStart.recentLimit == 5)
    }

    @Test("Kategorie-Kacheln: Markt-Reihenfolge ohne Doppelte, „Sonstiges“ als letzte Kachel")
    @MainActor
    func categoryOrder() {
        let names = SearchStart.categoryNames(["Sonstiges", "Obst & Gemüse", "Brot & Backwaren"])
        #expect(names.first == "Obst & Gemüse")
        #expect(names.last == "Sonstiges")
        #expect(names.count == 3)
        #expect(SearchStart.categoryLimit == 6)
    }
}
