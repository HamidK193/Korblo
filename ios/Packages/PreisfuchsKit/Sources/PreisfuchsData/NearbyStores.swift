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

    public var point: GeoPoint { GeoPoint(latitude: latitude, longitude: longitude) }

    public init(latitude: Double, longitude: Double, retailerName: String?) {
        self.latitude = latitude
        self.longitude = longitude
        self.retailerName = retailerName
    }

    private enum CodingKeys: String, CodingKey { case latitude, longitude, retailers }
    private struct Retailer: Decodable { let name: String? }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        latitude = try values.decode(Double.self, forKey: .latitude)
        longitude = try values.decode(Double.self, forKey: .longitude)
        retailerName = (try? values.decodeIfPresent(Retailer.self, forKey: .retailers))?.name
    }
}

/// PLZ und Umkreis wie im Web (web/src/stores.ts, comparison.ts) und auf Android (mobile/src/lib/osm.ts):
/// Filialen im Umkreis aus Supabase, daraus die Märkte vor Ort. Preise zählen dann nur von diesen Märkten
/// (Preise gelten je Kette, nicht je Filiale; bei Netto je Händler, docs/KETTEN.md „Umkreis je Händler“).
/// Ohne Standort bleibt alles wie bisher.
public enum NearbyStores {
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
                URLQueryItem(name: "select", value: "latitude,longitude,retailers(name)"),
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
            URLQueryItem(name: "select", value: "latitude,longitude,retailers(name)"),
            URLQueryItem(name: "postcode", value: "eq.\(postalCode)"),
            URLQueryItem(name: "is_active", value: "eq.true"),
            URLQueryItem(name: "latitude", value: "not.is.null"),
            URLQueryItem(name: "longitude", value: "not.is.null"),
            URLQueryItem(name: "limit", value: "200")
        ]))
        return try PriceDecoding.makeDecoder().decode([NearbyStoreRow].self, from: data)
    }
}
