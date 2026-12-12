import Foundation
import PreisfuchsDomain
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Markt-Logos nur aus der Datenbank (Tabelle `chain_logos`, öffentlicher Bucket logos; Betreiberentscheidung
/// 12.12.2026). Die App bringt keine Logos mit; ohne Eintrag zeigt sie ein Kürzel in Kettenfarbe (`ChainBadge`).
public enum ChainLogoRows {
    /// Zeilen aus `chain_logos`; nur bekannte Ketten mit https-Adresse.
    public static func parse(_ data: Data) throws -> [String: URL] {
        let rows = try JSONDecoder().decode([Row].self, from: data)
        var result: [String: URL] = [:]
        for row in rows {
            guard let id = row.chainId, Chains.chain(id: id) != nil,
                  let url = row.logoUrl.flatMap(URL.init(string:)), url.scheme?.lowercased() == "https"
            else { continue }
            result[id] = url
        }
        return result
    }

    private struct Row: Decodable {
        let chainId: String?
        let logoUrl: String?

        private enum CodingKeys: String, CodingKey {
            case chainId = "chain_id", logoUrl = "logo_url"
        }
    }
}

extension ArticleSearchService {
    /// Logos der Ketten (höchstens ein paar Dutzend Zeilen).
    public func chainLogos() async throws -> [String: URL] {
        let data = try await perform(try request(path: "rest/v1/chain_logos", query: [
            URLQueryItem(name: "select", value: "chain_id,logo_url")
        ]))
        return try ChainLogoRows.parse(data)
    }
}
