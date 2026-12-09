import Foundation

/// Teilen-Link einer Liste, gleiches Format wie Web und Android (Betreiberentscheidung 09.12.2026,
/// docs/PRIVACY_DATA_FLOW.md „Geteilte Listen“, web/src/cartShare.ts `buildCartShareUrl`):
/// `https://korblo.de/app/?cart=<id>:<menge>,<id>:<menge>`. Der Link öffnet die Web-App, die die Liste übernimmt;
/// er enthält keine Namen, Konten oder Standortdaten.
public enum ListShareLink {
    public static let baseURL = "https://korblo.de/app/"
    public static let maxItems = 50
    public static let maxQuantity = 99

    /// Web-ID eines Artikels: Katalogartikel als `article:<uuid>` (klein), Basics und Typen mit ihrer Typ-ID
    /// (z. B. `butter_250`, wie `isTypeId` in web/src/listIds.ts). Andere IDs kennt die Website nicht: nil.
    public static func webID(for productID: String) -> String? {
        if let uuid = UUID(uuidString: productID) { return "article:\(uuid.uuidString.lowercased())" }
        let isTypeID = productID.range(of: #"^[a-z0-9][a-z0-9_]*$"#, options: [.regularExpression, .caseInsensitive]) != nil
        return isTypeID && !productID.contains("__") ? productID : nil
    }

    /// Link für die Artikel in dieser Reihenfolge, Menge 1–99, höchstens 50 Artikel; nil ohne teilbaren Artikel.
    public static func url(items: [(id: String, quantity: Int)]) -> URL? {
        var seen = Set<String>()
        let entries = items.compactMap { item -> String? in
            guard let webID = webID(for: item.id), seen.insert(webID).inserted else { return nil }
            return "\(webID):\(min(maxQuantity, max(1, item.quantity)))"
        }.prefix(maxItems)
        guard !entries.isEmpty else { return nil }
        // Typ-IDs und UUIDs brauchen keine Kodierung; „:“ und „,“ bleiben lesbar wie im Web.
        return URL(string: "\(baseURL)?cart=\(entries.joined(separator: ","))")
    }
}
