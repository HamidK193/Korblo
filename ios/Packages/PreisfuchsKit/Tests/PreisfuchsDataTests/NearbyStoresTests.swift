import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("PLZ und Umkreis: Märkte in der Nähe")
struct NearbyStoresTests {
    private let center = GeoPoint(latitude: 52.52, longitude: 13.405)

    @Test("Abstand nach Großkreis und Rechteck um den Umkreis")
    func distanceAndBox() {
        let hamburg = GeoPoint(latitude: 53.5511, longitude: 9.9937)
        let distance = NearbyStores.distanceKM(center, hamburg)
        #expect(distance > 250 && distance < 262)
        #expect(NearbyStores.distanceKM(center, center) == 0)

        let box = NearbyStores.boundingBox(center: center, radiusKM: 10)
        #expect(box.minLatitude < center.latitude && box.maxLatitude > center.latitude)
        #expect(abs((box.maxLatitude - box.minLatitude) - 20 / 111.32) < 0.0001)
        // Längengrade liegen in Berlin enger beieinander: das Rechteck ist dort breiter in Grad.
        #expect(box.maxLongitude - box.minLongitude > box.maxLatitude - box.minLatitude)
    }

    @Test("Nur Standardketten mit Filiale im Umkreis zählen, Drogerien nicht; Netto zusätzlich je Händler")
    func chainsInRadius() {
        let rows = [
            row("Lidl", kmNorth: 2), row("Aldi Süd", kmNorth: 8), row("dm-drogerie markt", kmNorth: 1),
            row("Netto (Stavenhagen)", kmNorth: 1), row("Rewe", kmNorth: 20), row(nil, kmNorth: 1),
            row("Netto Marken-Discount", kmNorth: 12)
        ]
        #expect(NearbyStores.chains(in: rows, center: center, radiusKM: 10) == ["lidl", "aldi", "netto", "netto:netto_dansk"])
        #expect(NearbyStores.chains(in: rows, center: center, radiusKM: 25)
            == ["lidl", "aldi", "netto", "netto:netto_dansk", "netto:netto_md", "rewe"])
        #expect(NearbyStores.chains(in: [], center: center, radiusKM: 10).isEmpty)
    }

    @Test("Entfernung je Markt: nächste Filiale im Umkreis, Netto je Händler; dieselben Märkte wie chains(in:)")
    func storeDistances() throws {
        let rows = [
            row("Lidl", kmNorth: 2), row("Lidl", kmNorth: 1), row("dm-drogerie markt", kmNorth: 1),
            row("Netto (Stavenhagen)", kmNorth: 3), row("Netto Marken-Discount", kmNorth: 4), row(nil, kmNorth: 1),
            row("Rewe", kmNorth: 20)
        ]
        let distances = NearbyStores.distances(in: rows, center: center, radiusKM: 10)
        #expect(distances.keys == NearbyStores.chains(in: rows, center: center, radiusKM: 10))
        let lidl = try #require(distances.distanceKM(forRetailer: "Lidl"))
        #expect(abs(lidl - 1) < 0.01)
        let dansk = try #require(distances.distanceKM(forRetailer: "Netto (Stavenhagen)"))
        #expect(abs(dansk - 3) < 0.01)
        let discount = try #require(distances.distanceKM(forRetailer: "Netto Marken-Discount"))
        #expect(abs(discount - 4) < 0.01)
        // „Netto“ ohne Zusatz: jede Netto-Filiale zählt.
        let anyNetto = try #require(distances.distanceKM(forRetailer: "Netto"))
        #expect(abs(anyNetto - 3) < 0.01)
        #expect(distances.distanceKM(forRetailer: "Rewe") == nil)
        #expect(distances.distanceKM(forRetailer: "dm-drogerie markt") == nil)
        #expect(NearbyStores.distances(in: [], center: center, radiusKM: 10).isEmpty)
    }

    @Test("Mitte einer PLZ aus ihren Filialen")
    func postcodeCenter() throws {
        let middle = try #require(NearbyStores.center(of: [
            NearbyStoreRow(latitude: 52.0, longitude: 13.0, retailerName: "Lidl"),
            NearbyStoreRow(latitude: 52.2, longitude: 13.4, retailerName: nil)
        ]))
        #expect(abs(middle.latitude - 52.1) < 1e-9)
        #expect(abs(middle.longitude - 13.2) < 1e-9)
        #expect(NearbyStores.center(of: []) == nil)
    }

    @Test("Mit Umkreis bleiben nur Preise der Ketten vor Ort; alles andere am Produkt bleibt gleich")
    func scopedProduct() {
        let product = GroceryProduct(
            id: "milk", name: "Milch", category: "Milch, Molkerei & Eier", packageSize: "1 l", symbolName: "mug",
            prices: ["Lidl", "Rewe City", "dm-drogerie markt", "ALDI SÜD"].enumerated().map { index, retailer in
                PriceObservation(id: "p\(index)", retailer: retailer, storeLocation: "Deutschland", price: 1,
                                 observedAt: Date(timeIntervalSince1970: 0), source: "Test", sourceDetail: "", confidence: 1)
            },
            imageURL: URL(string: "https://example.org/milch.jpg"), brandName: "Marke", labels: ["en:organic"]
        )
        let scoped = NearbyStores.scoped(product, to: ["lidl", "rewe"])
        #expect(scoped.prices.map(\.retailer) == ["Lidl", "Rewe City"])
        // Netto je Händler: nur Netto Marken-Discount in der Nähe → kein Preis von Netto (Stavenhagen).
        let netto = GroceryProduct(
            id: "butter", name: "Butter", category: "Milch, Molkerei & Eier", packageSize: "250 g", symbolName: "basket",
            prices: ["Netto (Stavenhagen)", "Netto Marken-Discount", "Netto"].enumerated().map { index, retailer in
                PriceObservation(id: "n\(index)", retailer: retailer, storeLocation: "Deutschland", price: 1,
                                 observedAt: Date(timeIntervalSince1970: 0), source: "Test", sourceDetail: "", confidence: 1)
            }
        )
        let onlyDiscount = NearbyStores.chains(in: [row("Netto Marken-Discount", kmNorth: 1)], center: center, radiusKM: 5)
        #expect(NearbyStores.scoped(netto, to: onlyDiscount).prices.map(\.retailer) == ["Netto Marken-Discount", "Netto"])
        #expect(scoped.id == product.id && scoped.name == product.name && scoped.imageURL == product.imageURL)
        #expect(scoped.brandName == "Marke")
        #expect(scoped.labels == ["en:organic"])
        #expect(NearbyStores.scoped(product, to: []).prices.isEmpty)
    }

    @Test("Filialen im Umkreis: lesende Abfrage mit Rechteck, aktiv, seitenweise; Kette aus retailers(name)")
    func storesQuery() async throws {
        let payload = #"""
        [
          {"latitude":52.53,"longitude":13.41,"retailers":{"name":"Lidl"}},
          {"latitude":52.51,"longitude":13.39,"retailers":null}
        ]
        """#
        let service = ArticleSearchService(config: try nearbyConfig(), transport: { request in
            #expect(request.httpMethod == "GET")
            #expect(request.url?.path == "/rest/v1/stores")
            let items = try queryItems(request)
            #expect(items.first { $0.0 == "select" }?.1 == "latitude,longitude,street,postcode,city,retailers(name)")
            #expect(items.contains { $0 == ("is_active", "eq.true") })
            #expect(items.filter { $0.0 == "latitude" }.map { String($0.1.prefix(4)) } == ["gte.", "lte."])
            #expect(items.filter { $0.0 == "longitude" }.count == 2)
            #expect(items.contains { $0 == ("offset", "0") })
            #expect(items.contains { $0 == ("limit", "1000") })
            return (Data(payload.utf8), try nearbyResponse())
        })
        let rows = try await service.stores(near: center, radiusKM: 5)
        #expect(rows == [
            NearbyStoreRow(latitude: 52.53, longitude: 13.41, retailerName: "Lidl"),
            NearbyStoreRow(latitude: 52.51, longitude: 13.39, retailerName: nil)
        ])
    }

    @Test("Filialen einer PLZ; ungültige PLZ fragt nichts ab")
    func postcodeQuery() async throws {
        let service = ArticleSearchService(config: try nearbyConfig(), transport: { request in
            let items = try queryItems(request)
            #expect(items.contains { $0 == ("postcode", "eq.12345") })
            #expect(items.contains { $0 == ("latitude", "not.is.null") })
            return (Data(#"[{"latitude":52.5,"longitude":13.4,"retailers":{"name":"Rewe"}}]"#.utf8), try nearbyResponse())
        })
        #expect(try await service.stores(postalCode: "12345").count == 1)

        let silent = ArticleSearchService(config: try nearbyConfig(), transport: { _ in
            Issue.record("Ungültige PLZ darf nichts abfragen")
            return (Data("[]".utf8), try nearbyResponse())
        })
        #expect(try await silent.stores(postalCode: "1234").isEmpty)
        #expect(try await silent.stores(postalCode: "12a45").isEmpty)
    }

    @Test("Karte: Filialen der Standardketten im Umkreis, die nächste zuerst, jede einmal, mit Anschrift")
    func branchesForTheMap() throws {
        let near = NearbyStoreRow(latitude: center.latitude + 1 / 111.2, longitude: center.longitude,
                                  retailerName: "Rewe", street: "Königstraße 1", postcode: "70173", city: "Stuttgart")
        let rows = [row("Lidl", kmNorth: 3), near, near, row("Hofladen Müller", kmNorth: 0.5),
                    row(nil, kmNorth: 0.2), row("Netto Marken-Discount", kmNorth: 4), row("Lidl", kmNorth: 9)]
        let branches = NearbyStores.branches(in: rows, center: center, radiusKM: 5)
        #expect(branches.map(\.chainID) == ["rewe", "lidl", "netto"])
        #expect(branches.map(\.chainName) == ["Rewe", "Lidl", "Netto"])
        #expect(branches.first?.address == "Königstraße 1, 70173 Stuttgart")
        #expect(branches.last?.address == nil)
        #expect(abs((branches.first?.distanceKM ?? 0) - 1) < 0.05)
        #expect(Set(branches.map(\.id)).count == 3)
        #expect(NearbyStores.branches(in: rows, center: center, radiusKM: 10).count == 4)
        #expect(Set(branches.map(\.chainID)) == NearbyStores.chains(in: rows, center: center, radiusKM: 5)
            .filter { !$0.contains(":") })
    }

    @Test("Karte: Filialen, deren Kacheln sich überdecken würden, bilden eine Gruppe; die nächste führt sie an")
    func branchGroups() {
        func branch(_ id: String, north: Double, east: Double, km: Double) -> StoreBranch {
            StoreBranch(id: id, chainID: "rewe", chainName: "Rewe", address: nil,
                        point: GeoPoint(latitude: 48 + north, longitude: 9 + east), distanceKM: km)
        }
        let branches = [branch("a", north: 0, east: 0, km: 0.1), branch("b", north: 0.004, east: 0.004, km: 0.5),
                        branch("d", north: 0.004, east: 0.03, km: 2.2), branch("c", north: 0.05, east: 0, km: 5.5)]
        let groups = NearbyStores.groups(branches, latitudeStep: 0.01, longitudeStep: 0.015)
        #expect(groups.map { $0.members.map(\.id) } == [["a", "b"], ["d"], ["c"]])
        #expect(groups.map(\.id) == ["a+1", "d", "c"])
        #expect(groups.map(\.others) == [1, 0, 0])
        #expect(groups.first?.anchor.id == "a")
        // Weiter herausgezoomt ist eine Kachel in Grad größer: alles fällt zusammen.
        #expect(NearbyStores.groups(branches, latitudeStep: 0.1, longitudeStep: 0.1).map(\.id) == ["a+3"])
        // Nah herangezoomt steht jede Filiale für sich.
        #expect(NearbyStores.groups(branches, latitudeStep: 0.001, longitudeStep: 0.001).count == 4)
        #expect(NearbyStores.groups([], latitudeStep: 0.01, longitudeStep: 0.01).isEmpty)
    }

    @Test("Anschrift einer Filiale aus Straße, PLZ und Ort; Lücken fallen weg")
    func branchAddress() throws {
        #expect(NearbyStoreRow(latitude: 1, longitude: 1, retailerName: "Rewe", street: " Hauptstr. 2 ", postcode: nil,
                               city: "Ulm").address == "Hauptstr. 2, Ulm")
        #expect(NearbyStoreRow(latitude: 1, longitude: 1, retailerName: "Rewe", postcode: "89073").address == "89073")
        #expect(NearbyStoreRow(latitude: 1, longitude: 1, retailerName: "Rewe", street: "", city: " ").address == nil)
        let decoded = try JSONDecoder().decode([NearbyStoreRow].self, from: Data(#"""
        [{"latitude":48.7,"longitude":9.1,"street":"Marktplatz 3","postcode":"70173","city":"Stuttgart",
          "retailers":{"name":"Edeka"}},
         {"latitude":48.8,"longitude":9.2,"street":null,"retailers":{"name":"Lidl"}}]
        """#.utf8))
        #expect(decoded.map(\.address) == ["Marktplatz 3, 70173 Stuttgart", nil])
    }

    private func row(_ retailer: String?, kmNorth: Double) -> NearbyStoreRow {
        NearbyStoreRow(latitude: center.latitude + kmNorth / 111.2, longitude: center.longitude, retailerName: retailer)
    }
}

private func nearbyConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func nearbyResponse() throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/stores")!,
                                statusCode: 200, httpVersion: nil, headerFields: nil))
}

private func queryItems(_ request: URLRequest) throws -> [(String, String)] {
    let url = try #require(request.url)
    let items = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
    return items.map { ($0.name, $0.value ?? "") }
}
