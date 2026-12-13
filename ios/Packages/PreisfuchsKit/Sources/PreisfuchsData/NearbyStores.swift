import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsDomain

/// Punkt auf der Karte (WGS 84).
public struct GeoPoint: Codable, Hashable, Sendable {
    public let latitude: Double
    public let longitude: Double

    public init(latitude: Double, longitude: Double) {
        self.latitude = latitude
        self.longitude = longitude
    }
}

/// Filiale aus `stores` (wöchentlich aus OpenStreetMap importiert) mit dem Namen ihrer Kette.
public struct NearbyStoreRow: Decodable, Equatable, Sendable {
    public let latitude: Double
    public let longitude: Double
    public let retailerName: String?
    /// Anschrift aus OpenStreetMap, soweit dort eingetragen (für die Karte im Standort-Blatt).
    public let street: String?
    public let postcode: String?
    public let city: String?

    public var point: GeoPoint { GeoPoint(latitude: latitude, longitude: longitude) }

    /// „Königstraße 1, 70173 Stuttgart“; nil ohne Angaben.
    public var address: String? {
        let place = [postcode, city].compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: " ")
        let parts = [street?.trimmingCharacters(in: .whitespaces) ?? "", place].filter { !$0.isEmpty }
        return parts.isEmpty ? nil : parts.joined(separator: ", ")
    }

    public init(latitude: Double, longitude: Double, retailerName: String?,
                street: String? = nil, postcode: String? = nil, city: String? = nil) {
        self.latitude = latitude
        self.longitude = longitude
        self.retailerName = retailerName
        self.street = street
        self.postcode = postcode
        self.city = city
    }

    private enum CodingKeys: String, CodingKey { case latitude, longitude, retailers, street, postcode, city }
    private struct Retailer: Decodable { let name: String? }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        latitude = try values.decode(Double.self, forKey: .latitude)
        longitude = try values.decode(Double.self, forKey: .longitude)
        retailerName = (try? values.decodeIfPresent(Retailer.self, forKey: .retailers))?.name
        street = try? values.decodeIfPresent(String.self, forKey: .street)
        postcode = try? values.decodeIfPresent(String.self, forKey: .postcode)
        city = try? values.decodeIfPresent(String.self, forKey: .city)
    }
}

/// Filiale einer Standardkette im Umkreis, für die Karte im Standort-Blatt.
public struct StoreBranch: Identifiable, Equatable, Sendable {
    public let id: String
    /// Kennung und Name der Kette (`Chains`).
    public let chainID: String
    public let chainName: String
    public let address: String?
    public let point: GeoPoint
    /// Entfernung zur Mitte des Standorts.
    public let distanceKM: Double

    public init(id: String, chainID: String, chainName: String, address: String?, point: GeoPoint, distanceKM: Double) {
        self.id = id
        self.chainID = chainID
        self.chainName = chainName
        self.address = address
        self.point = point
        self.distanceKM = distanceKM
    }
}

/// Filialen, deren Kacheln auf der Karte übereinander lägen, als eine Gruppe (eine Kachel mit Zähler).
public struct StoreBranchGroup: Identifiable, Equatable, Sendable {
    /// Filiale der Gruppe, die der Mitte des Standorts am nächsten liegt; an ihrem Ort steht die Kachel.
    public let anchor: StoreBranch
    /// Alle Filialen der Gruppe, die nächste zuerst; `anchor` ist die erste.
    public let members: [StoreBranch]

    public var id: String { others == 0 ? anchor.id : "\(anchor.id)+\(others)" }
    /// Weitere Filialen neben `anchor`.
    public var others: Int { members.count - 1 }

    public init(anchor: StoreBranch, members: [StoreBranch]) {
        self.anchor = anchor
        self.members = members
    }
}

/// PLZ und Umkreis wie im Web (web/src/stores.ts, comparison.ts) und auf Android (mobile/src/lib/osm.ts):
/// Filialen im Umkreis aus Supabase, daraus die Märkte vor Ort. Preise zählen dann nur von diesen Märkten
/// (Preise gelten je Kette, nicht je Filiale; bei Netto je Händler, docs/KETTEN.md „Umkreis je Händler“).
/// Ohne Standort bleibt alles wie bisher.
public enum NearbyStores {
    /// Spalten der Abfragen auf `stores`.
    static let columns = "latitude,longitude,street,postcode,city,retailers(name)"
    public static let pageSize = 1_000
    public static let maxPages = 5

    /// Großkreis-Abstand in Kilometern.
    public static func distanceKM(_ a: GeoPoint, _ b: GeoPoint) -> Double {
        let rad = Double.pi / 180
        let dLat = (b.latitude - a.latitude) * rad
        let dLon = (b.longitude - a.longitude) * rad
        let h = pow(sin(dLat / 2), 2) + cos(a.latitude * rad) * cos(b.latitude * rad) * pow(sin(dLon / 2), 2)
        return 2 * 6371 * asin(min(1, sqrt(h)))
    }

    /// Rechteck um den Umkreis für die Datenbankabfrage (danach wird genau nach Abstand gefiltert).
    public static func boundingBox(center: GeoPoint, radiusKM: Double)
        -> (minLatitude: Double, maxLatitude: Double, minLongitude: Double, maxLongitude: Double) {
        let latDelta = radiusKM / 111.32
        let lonDelta = radiusKM / (111.32 * max(0.01, cos(center.latitude * Double.pi / 180)))
        return (center.latitude - latDelta, center.latitude + latDelta,
                center.longitude - lonDelta, center.longitude + lonDelta)
    }

    /// Märkte im Umkreis: Standardketten (IDs wie `BasicProduct.chainID`) mit mindestens einer Filiale dort und,
    /// bei Netto, „netto:<Händler>“ je Händler mit Filiale dort (`Chains.nearbyKeys`).
    public static func chains(in rows: [NearbyStoreRow], center: GeoPoint, radiusKM: Double) -> Set<String> {
        Chains.nearbyKeys(forStores: rows.compactMap { row in
            distanceKM(center, row.point) <= radiusKM ? row.retailerName : nil
        })
    }

    /// Filialen im Umkreis mit ihrer Entfernung zur Mitte, für die Sortierung „Entfernung“ (docs/SUCHE.md).
    /// Gleiche Filialen wie `chains(in:)`: `distances(…).keys` ergibt dieselben Märkte.
    public static func distances(in rows: [NearbyStoreRow], center: GeoPoint, radiusKM: Double) -> StoreDistances {
        StoreDistances(rows.compactMap { row -> StoreDistance? in
            let distance = distanceKM(center, row.point)
            guard distance <= radiusKM, let retailer = row.retailerName else { return nil }
            return StoreDistance(retailer: retailer, distanceKM: distance)
        })
    }

    /// Filialen der Standardketten im Umkreis für die Karte, die nächste zuerst; jede Filiale einmal.
    /// Dieselben Filialen zählen in `chains(in:)` (dort zusätzlich je Händler bei Netto).
    public static func branches(in rows: [NearbyStoreRow], center: GeoPoint, radiusKM: Double) -> [StoreBranch] {
        var seen: Set<String> = []
        var result: [StoreBranch] = []
        for row in rows {
            let distance = distanceKM(center, row.point)
            guard distance <= radiusKM, let retailer = row.retailerName,
                  let chain = Chains.chain(forRetailer: retailer), chain.isStandard else { continue }
            let id = "\(chain.id)@\(row.latitude),\(row.longitude)"
            guard seen.insert(id).inserted else { continue }
            result.append(StoreBranch(id: id, chainID: chain.id, chainName: chain.name, address: row.address,
                                      point: row.point, distanceKM: distance))
        }
        return result.sorted { ($0.distanceKM, $0.id) < ($1.distanceKM, $1.id) }
    }

    /// Fasst Filialen zusammen, deren Kacheln sich auf der Karte überdecken würden. `latitudeStep` und
    /// `longitudeStep` sind Höhe und Breite einer Kachel in Grad beim aktuellen Maßstab. Die Reihenfolge der
    /// Filialen (die nächste zuerst) bestimmt, welche Filiale eine Gruppe anführt.
    public static func groups(_ branches: [StoreBranch], latitudeStep: Double,
                              longitudeStep: Double) -> [StoreBranchGroup] {
        var anchors: [StoreBranch] = []
        var members: [[StoreBranch]] = []
        for branch in branches {
            let index = anchors.firstIndex { anchor in
                abs(anchor.point.latitude - branch.point.latitude) < latitudeStep
                    && abs(anchor.point.longitude - branch.point.longitude) < longitudeStep
            }
            if let index {
                members[index].append(branch)
            } else {
                anchors.append(branch)
                members.append([branch])
            }
        }
        return zip(anchors, members).map { StoreBranchGroup(anchor: $0, members: $1) }
    }

    /// Ungefähre Mitte einer PLZ aus den Filialen mit dieser PLZ; nil ohne Filialen.
    public static func center(of rows: [NearbyStoreRow]) -> GeoPoint? {
        guard !rows.isEmpty else { return nil }
        let count = Double(rows.count)
        return GeoPoint(latitude: rows.map(\.latitude).reduce(0, +) / count,
                        longitude: rows.map(\.longitude).reduce(0, +) / count)
    }

    /// Produkt nur mit Preisen von Märkten im Umkreis (wie `getDisplayPrices` im Web); andere Händler
    /// (Drogerien, unbekannte Ketten) fallen dann weg, weil ihre Nähe unbekannt ist. Ein Preis von Netto
    /// (Stavenhagen) bleibt nur mit einer Filiale von Netto (Stavenhagen) im Umkreis (`Chains.isNearby`).
    public static func scoped(_ product: GroceryProduct, to chains: Set<String>) -> GroceryProduct {
        product.replacingPrices(product.prices.filter { price in Chains.isNearby(retailer: price.retailer, in: chains) })
    }
}

extension ArticleSearchService {
    /// Aktive Filialen im Umkreis (Rechteck, höchstens 5 × 1.000 Zeilen), nur lesend.
    public func stores(near center: GeoPoint, radiusKM: Double) async throws -> [NearbyStoreRow] {
        let box = NearbyStores.boundingBox(center: center, radiusKM: radiusKM)
        let result = try await PagedLoader.loadAll(pageSize: NearbyStores.pageSize, maxPages: NearbyStores.maxPages) { from, to in
            try Task.checkCancellation()
            let data = try await perform(try request(path: "rest/v1/stores", query: [
                URLQueryItem(name: "select", value: NearbyStores.columns),
                URLQueryItem(name: "is_active", value: "eq.true"),
                URLQueryItem(name: "latitude", value: "gte.\(box.minLatitude)"),
                URLQueryItem(name: "latitude", value: "lte.\(box.maxLatitude)"),
                URLQueryItem(name: "longitude", value: "gte.\(box.minLongitude)"),
                URLQueryItem(name: "longitude", value: "lte.\(box.maxLongitude)"),
                URLQueryItem(name: "order", value: "id"),
                URLQueryItem(name: "offset", value: String(from)),
                URLQueryItem(name: "limit", value: String(to - from + 1))
            ]))
            return try PriceDecoding.makeDecoder().decode([NearbyStoreRow].self, from: data)
        }
        return result.items
    }

    /// Filialen mit dieser Postleitzahl (für die Mitte der PLZ ohne externen Ortsdienst).
    public func stores(postalCode: String) async throws -> [NearbyStoreRow] {
        guard LocationPreference.isValidPostalCode(postalCode) else { return [] }
        try Task.checkCancellation()
        let data = try await perform(try request(path: "rest/v1/stores", query: [
            URLQueryItem(name: "select", value: NearbyStores.columns),
            URLQueryItem(name: "postcode", value: "eq.\(postalCode)"),
            URLQueryItem(name: "is_active", value: "eq.true"),
            URLQueryItem(name: "latitude", value: "not.is.null"),
            URLQueryItem(name: "longitude", value: "not.is.null"),
            URLQueryItem(name: "limit", value: "200")
        ]))
        return try PriceDecoding.makeDecoder().decode([NearbyStoreRow].self, from: data)
    }
}
