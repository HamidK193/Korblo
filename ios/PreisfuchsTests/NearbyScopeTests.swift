import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("PLZ und Umkreis in der App")
struct NearbyScopeTests {
    @Test("Mit Umkreis zählen nur Ketten vor Ort; die Liste speichert alle Preise; ohne PLZ wieder ganz Deutschland")
    @MainActor
    func scopeKeepsSavedListComplete() async throws {
        let suite = "nearby-scope-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let full = try #require(model.products.first { $0.id == "milk_15" })
        #expect(Set(full.prices.map(\.retailer)) == ["Lidl", "Aldi Sued", "Rewe"])

        let notice = "Preise von Ketten mit Filiale bis 10 km um 12345"
        model.setNearbyChains(["lidl"], notice: notice)
        #expect(model.locationNotice == notice)
        // Start und Korb lassen die reine Umkreis-Zeile weg (UX v3), andere Seiten zeigen sie.
        #expect(model.locationNoticeIsScope)
        #expect(DataNotice.locationNotice(model, hidesScope: true) == nil)
        #expect(DataNotice.locationNotice(model, hidesScope: false) == notice)
        let nearby = try #require(model.products.first { $0.id == "milk_15" })
        #expect(!nearby.prices.isEmpty)
        #expect(nearby.prices.allSatisfy { $0.retailer == "Lidl" })

        model.toggleShopping(nearby)
        #expect(model.shoppingProducts.first?.prices.allSatisfy { $0.retailer == "Lidl" } == true)
        let restarted = PriceListModel(environment: .demo, defaults: defaults)
        #expect(restarted.shoppingProducts.first?.prices == full.prices)

        // Probleme bleiben überall sichtbar.
        model.setNearbyChains(nil, notice: "PLZ 12345 nicht gefunden · Preise aus ganz Deutschland")
        #expect(DataNotice.locationNotice(model, hidesScope: true) != nil)
        model.setNearbyChains(nil, notice: nil)
        #expect(model.locationNotice == nil)
        #expect(model.products.first { $0.id == "milk_15" }?.prices == full.prices)
        #expect(model.shoppingProducts.first?.prices == full.prices)
    }

    @Test("„Entfernung“ nur mit Filialen im Umkreis; fällt der Standort weg, gilt wieder „Empfohlen“")
    @MainActor
    func distanceSortNeedsStores() async throws {
        let suite = "nearby-distance-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        #expect(!model.sortOptions.contains(.distance))

        let stores = StoreDistances([StoreDistance(retailer: "Lidl", distanceKM: 1.5)])
        model.setNearbyChains(stores.keys, notice: nil, distances: stores)
        #expect(model.sortOptions.last == .distance)
        model.filters.sort = .distance
        #expect(model.filteredProducts.allSatisfy { product in product.prices.allSatisfy { $0.retailer == "Lidl" } })

        model.setNearbyChains(nil, notice: nil)
        #expect(model.storeDistances == nil)
        #expect(model.filters.sort == .recommended)
        #expect(!model.sortOptions.contains(.distance))
    }

    @Test("Demo-Modus ohne Supabase filtert nicht nach PLZ")
    @MainActor
    func demoIgnoresPostalCode() async throws {
        let suite = "nearby-demo-test-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        await model.loadIfNeeded()
        let before = model.products
        await model.updateLocation(postalCode: "12345", radiusKM: 10)
        #expect(model.nearbyChains == nil)
        #expect(model.locationNotice == nil)
        #expect(model.products == before)
    }
}
