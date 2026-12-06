import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Lokale JSON-Listen")
struct LocalSelectionStoreTests {
    @Test("Alte Listen behalten Artikel und Preise ohne ungeprüfte Fotos")
    @MainActor
    func legacyPhotosAreClearedWithoutLosingSelections() throws {
        let suite = "selection-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let product = try #require(DemoPriceService().loadProducts().first)
        let withPhoto = GroceryProduct(
            id: product.id, name: product.name, category: product.category, packageSize: product.packageSize,
            symbolName: product.symbolName, prices: product.prices, imageURL: URL(string: "https://example.org/pack.jpg")
        )
        let original = LocalSelections(shopping: [withPhoto], favorites: [withPhoto])
        defaults.set(try JSONEncoder().encode(original), forKey: "korbwert.selections.v1.observations")
        let store = LocalSelectionStore(defaults: defaults, namespace: "observations")
        let migrated = try store.load()
        #expect(migrated.shopping.first?.id == product.id)
        #expect(migrated.shopping.first?.prices == product.prices)
        #expect(migrated.shopping.first?.imageURL == nil)
        #expect(migrated.favorites.first?.imageURL == nil)
        try store.save(original)
        #expect(try store.load() == original)
    }

    @Test("Neue Speicherinstanz erhält Einkauf und Favoriten samt Quelle und Datum")
    @MainActor
    func restartRetainsSelections() throws {
        let suite = "selection-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let product = try #require(DemoPriceService().loadProducts().first)
        let saved = LocalSelections(shopping: [product], favorites: [product])
        try LocalSelectionStore(defaults: defaults, namespace: "demo").save(saved)
        let reopenedDefaults = try #require(UserDefaults(suiteName: suite))
        #expect(try LocalSelectionStore(defaults: reopenedDefaults, namespace: "demo").load() == saved)
        #expect(try LocalSelectionStore(defaults: reopenedDefaults, namespace: "observations").load() == LocalSelections())
        try LocalSelectionStore(defaults: reopenedDefaults, namespace: "demo").save(LocalSelections())
        #expect(try LocalSelectionStore(defaults: defaults, namespace: "demo").load() == LocalSelections())
    }

    @Test("Beschädigtes JSON wird gemeldet und beim Lesen nicht überschrieben")
    @MainActor
    func corruptJSON() throws {
        let suite = "selection-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let data = Data("invalid".utf8)
        defaults.set(data, forKey: "korbwert.selections.v1.demo")
        #expect(throws: (any Error).self) { try LocalSelectionStore(defaults: defaults, namespace: "demo").load() }
        #expect(defaults.data(forKey: "korbwert.selections.v1.demo") == data)
    }
}
