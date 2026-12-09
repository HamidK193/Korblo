import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Offline-Speicher der Preise und Neuladen")
struct PriceSnapshotCacheTests {
    @Test("Geladene Beobachtungen kommen mit Ladezeitpunkt als gespeicherte Daten zurück, nie als live")
    func roundTrip() throws {
        let cache = temporaryCache()
        defer { cache.clear() }
        let loadedAt = try #require(ISO8601DateFormatter().date(from: "2026-12-03T08:15:00Z"))
        let snapshot = PriceSnapshot(products: [sampleProduct()], loadedAt: loadedAt, truncated: true, origin: .live)

        try cache.save(snapshot)
        let restored = try #require(cache.load())
        #expect(restored.origin == .cached)
        #expect(restored.loadedAt == loadedAt)
        #expect(restored.truncated)
        #expect(restored.products == snapshot.products)
        #expect(restored.products.first?.prices.first?.price == Decimal(string: "1.79"))
    }

    @Test("Demodaten werden nicht gespeichert; fehlende oder kaputte Dateien ergeben nichts")
    func ignoresDemoAndBrokenFiles() throws {
        let cache = temporaryCache()
        defer { cache.clear() }
        try cache.save(PriceSnapshot(products: [sampleProduct()], loadedAt: .now, truncated: false, origin: .demo))
        #expect(cache.load() == nil)

        try FileManager.default.createDirectory(at: cache.fileURL.deletingLastPathComponent(),
                                                withIntermediateDirectories: true)
        try Data("kein JSON".utf8).write(to: cache.fileURL)
        #expect(cache.load() == nil)
    }

    @Test("Neu laden erst, wenn die Daten 30 Minuten alt sind oder fehlen")
    func refreshPolicy() throws {
        let loadedAt = try #require(ISO8601DateFormatter().date(from: "2026-12-09T10:00:00Z"))
        #expect(PriceRefreshPolicy.needsRefresh(loadedAt: nil, now: loadedAt))
        #expect(!PriceRefreshPolicy.needsRefresh(loadedAt: loadedAt, now: loadedAt.addingTimeInterval(60)))
        #expect(!PriceRefreshPolicy.needsRefresh(loadedAt: loadedAt, now: loadedAt.addingTimeInterval(29 * 60)))
        #expect(PriceRefreshPolicy.needsRefresh(loadedAt: loadedAt, now: loadedAt.addingTimeInterval(30 * 60)))
    }

    private func temporaryCache() -> PriceSnapshotCache {
        PriceSnapshotCache(fileURL: FileManager.default.temporaryDirectory
            .appendingPathComponent("korblo-cache-test-\(UUID().uuidString)")
            .appendingPathComponent("prices.json"))
    }

    private func sampleProduct() -> GroceryProduct {
        GroceryProduct(
            id: "11111111-1111-4111-8111-111111111111", name: "Butter", category: "Milch, Molkerei & Eier",
            packageSize: "250 g", symbolName: "basket",
            prices: [PriceObservation(
                id: "obs-1", retailer: "Lidl", storeLocation: "Deutschland", price: Decimal(string: "1.79")!,
                unitPrice: Decimal(string: "7.16"), unit: "kg",
                observedAt: ISO8601DateFormatter().date(from: "2026-12-02T09:30:00Z")!,
                source: "Open Prices", sourceDetail: "ODbL", confidence: 1
            )]
        )
    }
}
