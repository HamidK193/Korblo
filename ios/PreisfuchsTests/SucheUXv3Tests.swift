import Foundation
import PreisfuchsData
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

extension SucheUXv3Tests {
    @Test("Die Katalogantwort enthält die Unterarten und bestimmt ihre Reihenfolge")
    @MainActor
    func catalogOrder() throws {
        let suite = "catalog-order-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let model = PriceListModel(environment: .demo, defaults: defaults)
        let sparkling = try entry("Classic", privateLabel: true)
        let still = try entry("Naturell")
        let medium = try entry("Medium")
        let wetFood = try entry("Feine Häppchen in Gelee")
        let dryFood = try entry("Knuspermix")
        let waterQuery = CatalogQuery(term: "Wasser", category: nil, enabled: true)
        let catQuery = CatalogQuery(term: "Katzenfutter", category: nil, enabled: true)
        #expect(model.catalogSearchRows([sparkling, still, medium], query: waterQuery).map(\.id)
                == [sparkling.id, still.id, medium.id])
        #expect(model.catalogSearchRows([wetFood, dryFood], query: catQuery).map(\.id) == [wetFood.id, dryFood.id])
        let brand = CatalogQuery(term: "Beispielmarke", category: nil, enabled: true)
        #expect(model.catalogSearchRows([still], query: brand).map(\.id) == [still.id])
        model.filters.privateLabelOnly = true
        #expect(model.catalogSearchRows([still, sparkling, medium], query: waterQuery).map(\.id) == [sparkling.id])
        model.filters.offersOnly = true
        #expect(model.catalogSearchRows([sparkling], query: waterQuery).isEmpty)
    }

    @Test("Eine GTIN lässt sich nur vollständig zuordnen")
    func exactGTIN() throws {
        let exact = try entry("Naturell", gtin: "4001234567890")
        let other = try entry("4001234567890 Classic", gtin: "4001234567891")
        let query = CatalogQuery(term: "4001234567890", category: nil, enabled: true)
        #expect(query.matchingEntries([other, exact]).map(\.id) == [exact.id])
    }

    @Test("Belegte Produktarten ergänzen die Metazeile in der Textsuche")
    @MainActor
    func searchKindMetadata() throws {
        let water = CatalogQuery(term: "Wasser", category: nil, enabled: true)
        let cat = CatalogQuery(term: "Katzenfutter", category: nil, enabled: true)
        let labels = [
            (water, "water_still", "Still"), (water, "water_medium", "Medium"),
            (water, "water_sparkling", "Sprudel"), (water, "water_flavoured", "Mit Geschmack"),
            (cat, "cat_wet", "Nassfutter"), (cat, "cat_dry", "Trockenfutter"),
            (cat, "cat_snack", "Katzensnack"), (cat, "cat_supplement", "Ergänzungsfutter")
        ]
        for (query, key, label) in labels {
            let item = try entry("Beispiel", searchKind: key)
            let product = item.product()
            #expect(query.searchKindLabel(for: item) == label)
            #expect(ProductRowContent.details(product: product, best: nil, searchKindLabel: label) == "1 l · \(label)")
            #expect(product.brandName == "Beispielmarke")
        }
    }

    @Test("Unbekannte Arten, Kategorie, GTIN und Titel-Dubletten behalten die normale Metazeile")
    func searchKindFallback() throws {
        let query = CatalogQuery(term: "Wasser", category: nil, enabled: true)
        let category = CatalogQuery(term: "", category: "Getränke", enabled: true)
        let barcode = CatalogQuery(term: "4001234567890", category: nil, enabled: true)
        let known = try entry("Gerolsteiner", searchKind: "water_sparkling")
        #expect(category.searchKindLabel(for: known) == nil)
        #expect(barcode.searchKindLabel(for: known) == nil)
        for raw in [nil, NSNull(), "water_unknown"] as [Any?] {
            let item = try entry("Wasser", searchKind: raw)
            #expect(query.searchKindLabel(for: item) == nil)
        }
        let inName = try entry("Stilles Wasser", searchKind: "water_still")
        let inCompound = try entry("Sprudelwasser", searchKind: "water_sparkling")
        let explicit = try entry("Wasser MEDIUM", searchKind: "water_medium")
        #expect(query.searchKindLabel(for: inName) == nil)
        #expect(query.searchKindLabel(for: inCompound) == nil)
        #expect(query.searchKindLabel(for: explicit) == nil)
    }

    private func entry(_ name: String, gtin: String = "4001234567890", privateLabel: Bool = false,
                       searchKind: Any? = nil) throws -> CatalogEntry {
        var fields: [String: Any] = [
            "article_id": UUID().uuidString, "product_id": "test", "gtin": gtin,
            "name": name, "category": "Sonstiges", "package_size": "1 l", "has_price": true,
            "brand_name": "Beispielmarke", "brand_type": privateLabel ? "private_label" : "brand"
        ]
        fields["search_kind"] = searchKind
        let json = try JSONSerialization.data(withJSONObject: fields)
        return try PriceDecoding.makeDecoder().decode(CatalogEntry.self, from: json)
    }
}
