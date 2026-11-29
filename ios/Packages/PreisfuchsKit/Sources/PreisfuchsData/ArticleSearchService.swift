import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsDomain

/// Decode with PriceDecoding.makeDecoder(), like the other REST rows.
public struct ArticleSearchHit: Decodable, Identifiable, Equatable, Sendable {
    public let articleId: UUID
    public let productId: String
    public let gtin: String?
    public let name: String
    public let brandName: String?
    public let bestPrice: Decimal?
    public let bestPriceObservedAt: Date?
    public let offerCount: Int
    public let imageUrl: String?
    public let rank: Double

    public var id: UUID { articleId }

    private enum CodingKeys: String, CodingKey {
        case articleId, productId, gtin, name, brandName, bestPrice
        case bestPriceObservedAt, offerCount, imageUrl, rank
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        articleId = try values.decode(UUID.self, forKey: .articleId)
        productId = try values.decode(String.self, forKey: .productId)
        gtin = try values.decodeIfPresent(String.self, forKey: .gtin)
        name = try values.decode(String.self, forKey: .name)
        brandName = try values.decodeIfPresent(String.self, forKey: .brandName)
        bestPrice = try values.decodeIfPresent(FlexibleNumber.self, forKey: .bestPrice)?.value
        bestPriceObservedAt = try values.decodeIfPresent(Date.self, forKey: .bestPriceObservedAt)
        offerCount = try values.decode(Int.self, forKey: .offerCount)
        imageUrl = try values.decodeIfPresent(String.self, forKey: .imageUrl)
        rank = try values.decode(Double.self, forKey: .rank)
    }
}

public protocol ArticleSearchServicing: Sendable {
    func search(_ query: String, limit: Int) async throws -> [ArticleSearchHit]
}

public struct ArticleSearchService: ArticleSearchServicing {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, HTTPURLResponse)
    private let config: AppConfig
    private let queryBuilder: ArticleSearchQuery
    private let transport: Transport

    public init(config: AppConfig, queryBuilder: ArticleSearchQuery = ArticleSearchQuery(),
                transport: @escaping Transport = ArticleSearchService.send) {
        self.config = config
        self.queryBuilder = queryBuilder
        self.transport = transport
    }

    public func search(_ query: String, limit: Int = 30) async throws -> [ArticleSearchHit] {
        guard let q = queryBuilder.build(query) else { return [] }
        try Task.checkCancellation()
        var request = request(path: "rest/v1/rpc/search_articles")
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(SearchBody(q: q, maxResults: min(50, max(1, limit))))
        let data = try await perform(request)
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([ArticleSearchHit].self, from: data)
    }

    /// Load real observations before opening the existing product sheet. Never turn
    /// the RPC summary (which lacks source/conditions) into a PriceObservation.
    public func loadProduct(for hit: ArticleSearchHit) async throws -> GroceryProduct? {
        let result = try await PagedLoader.loadAll { from, to in
            try Task.checkCancellation()
            var components = URLComponents(url: config.supabaseURL.appendingPathComponent("rest/v1/current_price_observations"),
                                           resolvingAgainstBaseURL: false)
            components?.queryItems = [
                URLQueryItem(name: "select", value: PriceRow.selectColumns),
                URLQueryItem(name: "article_id", value: "eq.\(hit.articleId.uuidString)"),
                URLQueryItem(name: "order", value: "id"),
                URLQueryItem(name: "offset", value: String(from)),
                URLQueryItem(name: "limit", value: String(to - from + 1))
            ]
            guard let url = components?.url else { throw URLError(.badURL) }
            var request = request(path: "rest/v1/current_price_observations")
            request.url = url
            let data = try await perform(request)
            return try PriceDecoding.makeDecoder().decode([PriceRow].self, from: data)
        }
        try Task.checkCancellation()
        // Do not open an apparently complete comparison when the safety cap is hit.
        guard !result.truncated else { throw URLError(.dataLengthExceedsMaximum) }
        return PriceProductMapper.products(from: result.items).first
    }

    private func request(path: String) -> URLRequest {
        var request = URLRequest(url: config.supabaseURL.appendingPathComponent(path))
        request.timeoutInterval = 15
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(config.anonKey)", forHTTPHeaderField: "Authorization")
        return request
    }

    private func perform(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await transport(request)
        guard (200..<300).contains(response.statusCode) else { throw URLError(.badServerResponse) }
        return data
    }

    public static func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let session = URLSession(configuration: .ephemeral, delegate: SearchRedirectPolicy(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        return (data, response)
    }

    private struct SearchBody: Encodable {
        let q: String
        let maxResults: Int
        enum CodingKeys: String, CodingKey { case q, maxResults = "max_results" }
    }
}

private final class SearchRedirectPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
