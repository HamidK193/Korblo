import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// KI-Bild eines Basics-Typs aus der Datenbank (Tabelle `basic_images`, Bucket packshots). Die App bringt
/// keine eigenen Bilder mehr mit (Betreiberentscheidung 11.12.2026).
public struct BasicImageURLs: Equatable, Sendable {
    public let full: URL
    public let thumb: URL

    public init(full: URL, thumb: URL) {
        self.full = full
        self.thumb = thumb
    }
}

public enum BasicImageRows {
    /// Zeilen aus `basic_images`; nur gültige Typen mit https-Adressen.
    public static func parse(_ data: Data) throws -> [String: BasicImageURLs] {
        let rows = try JSONDecoder().decode([Row].self, from: data)
        var result: [String: BasicImageURLs] = [:]
        for row in rows {
            guard let type = row.basicType, type.range(of: "^[a-z0-9_]{1,64}$", options: .regularExpression) != nil,
                  let full = https(row.imageUrl), let thumb = https(row.thumbUrl) else { continue }
            result[type] = BasicImageURLs(full: full, thumb: thumb)
        }
        return result
    }

    private static func https(_ value: String?) -> URL? {
        guard let url = value.flatMap(URL.init(string:)), url.scheme?.lowercased() == "https" else { return nil }
        return url
    }

    private struct Row: Decodable {
        let basicType: String?
        let imageUrl: String?
        let thumbUrl: String?

        private enum CodingKeys: String, CodingKey {
            case basicType = "basic_type", imageUrl = "image_url", thumbUrl = "thumb_url"
        }
    }
}

extension ArticleSearchService {
    /// Alle freigegebenen Basics-Bilder (wenige Dutzend Zeilen).
    public func basicImages() async throws -> [String: BasicImageURLs] {
        let data = try await perform(try request(path: "rest/v1/basic_images", query: [
            URLQueryItem(name: "select", value: "basic_type,image_url,thumb_url")
        ]))
        return try BasicImageRows.parse(data)
    }
}
