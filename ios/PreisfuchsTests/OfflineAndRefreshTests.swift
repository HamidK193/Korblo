import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Neuladen im Vordergrund und Start ohne Netz")
struct OfflineAndRefreshTests {
    @Test("Rückkehr in den Vordergrund lädt erst nach 30 Minuten neu, Ziehen zum Aktualisieren immer")
    @MainActor
    func refreshOnlyWhenStale() async throws {
        let loadedAt = try #require(ISO8601DateFormatter().date(from: "2026-12-09T10:00:00Z"))
        let service = CountingPrices(snapshot: liveSnapshot(loadedAt: loadedAt))
        let model = PriceListModel(environment: AppEnvironment(origin: .demo, prices: service, auth: nil))
        await model.loadIfNeeded()
        #expect(await service.calls == 1)

        await model.refreshIfStale(now: loadedAt.addingTimeInterval(5 * 60))
        await model.refreshIfStale(now: loadedAt.addingTimeInterval(29 * 60))
        #expect(await service.calls == 1)

        await model.refreshIfStale(now: loadedAt.addingTimeInterval(31 * 60))
        #expect(await service.calls == 2)

        await model.reload()
        #expect(await service.calls == 3)
    }

    @Test("Ohne Netz startet die App mit dem gespeicherten Stand, klar als gespeichert gekennzeichnet")
    @MainActor
    func offlineStartShowsCachedSnapshot() async throws {
        let cache = PriceSnapshotCache(fileURL: FileManager.default.temporaryDirectory
            .appendingPathComponent("korblo-offline-test-\(UUID().uuidString)")
            .appendingPathComponent("prices.json"))
        defer { cache.clear() }
        let loadedAt = try #require(ISO8601DateFormatter().date(from: "2026-12-03T08:00:00Z"))
        let snapshot = liveSnapshot(loadedAt: loadedAt)

        let online = PriceListModel(environment: AppEnvironment(origin: .demo, prices: CountingPrices(snapshot: snapshot), auth: nil),
                                    snapshotCache: cache)
        await online.loadIfNeeded()
        await online.cacheWrite?.value
        #expect(online.origin == .live)

        let offline = PriceListModel(environment: AppEnvironment(origin: .demo, prices: OfflinePrices(), auth: nil),
                                     snapshotCache: cache)
        await offline.loadIfNeeded()
        #expect(offline.products.map(\.id) == snapshot.products.map(\.id))
        #expect(offline.origin == .cached)
        #expect(offline.loadedAt == loadedAt)
        #expect(offline.errorMessage != nil)
    }

    @Test("Scheitert ein späteres Neuladen, gelten die gezeigten Daten nicht mehr als frisch")
    @MainActor
    func failedRefreshMarksDataAsCached() async throws {
        let service = FailingAfterFirst(snapshot: liveSnapshot(loadedAt: .now))
        let model = PriceListModel(environment: AppEnvironment(origin: .demo, prices: service, auth: nil))
        await model.loadIfNeeded()
        #expect(model.origin == .live)
        await model.reload()
        #expect(model.origin == .cached)
        #expect(!model.products.isEmpty)
    }

    @Test("Nach dem ersten Netzfehler lädt die Wiederholung Preise für den vorhandenen Korb")
    @MainActor
    func firstLoadFailureCanBeRetried() async throws {
        let snapshot = liveSnapshot(loadedAt: .now)
        let product = try #require(snapshot.products.first)
        let defaults = try #require(UserDefaults(suiteName: UUID().uuidString))
        let service = FailingBeforeFirstSnapshot(snapshot: snapshot)
        let model = PriceListModel(environment: AppEnvironment(origin: .demo, prices: service, auth: nil),
                                   defaults: defaults)
        model.searchText = "Butter"
        model.toggleShopping(product)
        #expect(model.awaitsFirstPrices)

        await model.reload()
        #expect(!model.awaitsFirstPrices)
        #expect(model.errorMessage != nil)
        #expect(model.searchText == "Butter")
        #expect(model.shoppingIDs.contains(product.id))

        await model.reload()
        #expect(!model.awaitsFirstPrices)
        #expect(model.errorMessage == nil)
        #expect(model.loadedAt == snapshot.loadedAt)
        #expect(model.searchText == "Butter")
        #expect(model.shoppingIDs.contains(product.id))
    }

    private func liveSnapshot(loadedAt: Date) -> PriceSnapshot {
        let product = GroceryProduct(
            id: "11111111-1111-4111-8111-111111111111", name: "Butter", category: "Milch, Molkerei & Eier",
            packageSize: "250 g", symbolName: "basket",
            prices: [PriceObservation(id: "obs-1", retailer: "Lidl", storeLocation: "Deutschland",
                                      price: Decimal(string: "1.79")!, observedAt: loadedAt.addingTimeInterval(-86_400),
                                      source: "Open Prices", sourceDetail: "ODbL", confidence: 1)]
        )
        return PriceSnapshot(products: [product], loadedAt: loadedAt, truncated: false, origin: .live)
    }
}

private actor CountingPrices: PriceServicing {
    let snapshot: PriceSnapshot
    private(set) var calls = 0

    init(snapshot: PriceSnapshot) { self.snapshot = snapshot }

    func loadCurrentPrices() async throws -> PriceSnapshot {
        calls += 1
        return snapshot
    }
}

private struct OfflinePrices: PriceServicing {
    func loadCurrentPrices() async throws -> PriceSnapshot { throw URLError(.notConnectedToInternet) }
}

private actor FailingAfterFirst: PriceServicing {
    let snapshot: PriceSnapshot
    private var calls = 0

    init(snapshot: PriceSnapshot) { self.snapshot = snapshot }

    func loadCurrentPrices() async throws -> PriceSnapshot {
        calls += 1
        if calls > 1 { throw URLError(.notConnectedToInternet) }
        return snapshot
    }
}

private actor FailingBeforeFirstSnapshot: PriceServicing {
    let snapshot: PriceSnapshot
    private var hasFailed = false

    init(snapshot: PriceSnapshot) { self.snapshot = snapshot }

    func loadCurrentPrices() async throws -> PriceSnapshot {
        if !hasFailed {
            hasFailed = true
            throw URLError(.notConnectedToInternet)
        }
        return snapshot
    }
}
