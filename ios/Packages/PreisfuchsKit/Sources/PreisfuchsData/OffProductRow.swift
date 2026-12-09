import Foundation

/// Decode with PriceDecoding.makeDecoder() (snake_case REST keys).
public struct OffProductRow: Decodable, Sendable {
    public static let baseColumns = "gtin,image_url,image_license,image_attribution,source_url"
    public static let selectColumns = baseColumns + ",image_thumb_url"

    public let gtin: String
    public let imageUrl: String?
    public let imageThumbUrl: String?
    public let sourceUrl: String?
    public let imageLicense: String?
    public let imageAttribution: String?

    public var preferredImageURL: URL? {
        Self.webURL(imageThumbUrl) ?? Self.webURL(imageUrl)
    }

    public var sourceURL: URL? { Self.webURL(sourceUrl) }

    private static func webURL(_ value: String?) -> URL? {
        guard let value,
              let url = URL(string: value.trimmingCharacters(in: .whitespacesAndNewlines)),
              url.scheme?.lowercased() == "https",
              let host = url.host, !host.isEmpty else { return nil }
        return url
    }
}

/// KI-Produktbilder aus der Bild-Pipeline (backend/jobs/ai_packshots.py) liegen im Speicher unter
/// `packshots/ki/`. Am Bild ohne sichtbares Kennzeichen (Betreiberentscheidung 08.12.2026); die Apps
/// nennen sie im Screenreader-Label und auf der Seite „Datenquellen“.
public enum AIPackshot {
    public static func isAIImage(_ url: URL?) -> Bool {
        guard let url, url.scheme?.lowercased() == "https" else { return false }
        return url.path.contains("/packshots/ki/")
    }
}
