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
    /// Pause vor dem ersten neuen Versuch nach einer Zeitüberschreitung der Datenbank (57014); der zweite wartet
    /// doppelt so lange.
    private let timeoutRetryDelay: Duration

    public init(config: AppConfig, queryBuilder: ArticleSearchQuery = ArticleSearchQuery(),
                transport: @escaping Transport = ArticleSearchService.send,
                timeoutRetryDelay: Duration = .milliseconds(800)) {
        self.config = config
        self.queryBuilder = queryBuilder
        self.transport = transport
        self.timeoutRetryDelay = timeoutRetryDelay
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

    /// Eine Seite des Katalogs. `onlyPriced`: nur Artikel mit Preis (`only_priced`, Migration 20261214130000);
    /// Listen nutzen das, Scan und Nachschlagen per ID brauchen den ganzen Katalog.
    public func browse(term: String, category: String? = nil, after cursor: CatalogCursor? = nil,
                       pageSize: Int = 40, onlyPriced: Bool = false) async throws -> CatalogPage {
        try Task.checkCancellation()
        let size = min(100, max(1, pageSize))
        var request = request(path: "rest/v1/rpc/catalog_page")
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(CatalogBody(
            term: term, categories: category.map { [$0] }, afterName: cursor?.name,
            afterArticle: cursor?.articleID, pageSize: size, onlyPriced: onlyPriced ? true : nil
        ))
        let data = try await perform(request)
        try Task.checkCancellation()
        let batch = try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: data)
        let entries = Array(batch.prefix(size))
        let next = batch.count > size ? entries.last.map { CatalogCursor(name: $0.name, articleID: $0.id) } : nil
        return CatalogPage(entries: entries, next: next)
    }

    public func categories() async throws -> [CatalogCategory] {
        let data = try await perform(request(path: "rest/v1/public_catalog_categories"))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([CatalogCategory].self, from: data)
    }

    /// Ein Katalogartikel per ID (zum Öffnen einer anderen Größe).
    public func entry(articleID: UUID) async throws -> CatalogEntry? {
        let data = try await perform(try request(path: "rest/v1/public_catalog_articles", query: [
            URLQueryItem(name: "article_id", value: "eq.\(articleID.uuidString.lowercased())"),
            URLQueryItem(name: "limit", value: "1")
        ]))
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: data).first
    }

    /// „Andere Größen“: dieselbe Familie (`family_key`) in anderen Packungen mit dem günstigsten
    /// aktuellen Preis je Größe (nur Preise für alle, ohne App- und persönliche Coupons). Ohne Familie leer.
    public func otherSizes(of articleID: UUID) async throws -> [ProductFamilies.SizeOption] {
        let decoder = PriceDecoding.makeDecoder()
        let ownData = try await perform(try request(path: "rest/v1/public_catalog_articles", query: [
            URLQueryItem(name: "select", value: "article_id,family_key"),
            URLQueryItem(name: "article_id", value: "eq.\(articleID.uuidString.lowercased())"),
            URLQueryItem(name: "limit", value: "1")
        ]))
        guard let familyKey = try decoder.decode([FamilyKeyRow].self, from: ownData).first?.familyKey,
              !familyKey.isEmpty else { return [] }

        try Task.checkCancellation()
        let familyData = try await perform(try request(path: "rest/v1/public_catalog_articles", query: [
            URLQueryItem(name: "select", value: "article_id,package,package_size,has_price,image_url"),
            URLQueryItem(name: "family_key", value: "eq.\(familyKey)"),
            URLQueryItem(name: "order", value: "article_id"),
            URLQueryItem(name: "limit", value: "100")
        ]))
        let rows = try decoder.decode([FamilyRow].self, from: familyData)
        let members = rows.map { row in
            ProductFamilies.Member(
                articleID: row.articleId.uuidString,
                sizeKey: ProductFamilies.sizeKey(total: row.package?.total, unit: row.package?.unit, packageSize: row.packageSize),
                size: ProductFamilies.sizeLabel(total: row.package?.total, unit: row.package?.unit, count: row.package?.count,
                                                amount: row.package?.amount, packageSize: row.packageSize),
                amount: row.package?.total,
                hasImage: Self.isHTTPS(row.imageUrl)
            )
        }
        let pricedIDs = rows.filter { $0.hasPrice != false && $0.articleId != articleID }
            .map { $0.articleId.uuidString.lowercased() }
        var prices: [ProductFamilies.Price] = []
        if !pricedIDs.isEmpty {
            try Task.checkCancellation()
            let priceData = try await perform(try request(path: "rest/v1/current_price_observations", query: [
                URLQueryItem(name: "select", value: "article_id,price,unit_price,unit,observed_at"),
                URLQueryItem(name: "article_id", value: "in.(\(pricedIDs.joined(separator: ",")))"),
                URLQueryItem(name: "is_personalized", value: "eq.false"),
                URLQueryItem(name: "requires_app", value: "eq.false"),
                URLQueryItem(name: "order", value: "price"),
                URLQueryItem(name: "limit", value: "1000")
            ]))
            prices = try decoder.decode([FamilyPriceRow].self, from: priceData).map { row in
                ProductFamilies.Price(articleID: row.articleId.uuidString, price: row.price.value,
                                      unitPrice: row.unitPrice?.value, unit: row.unit, observedAt: row.observedAt)
            }
        }
        try Task.checkCancellation()
        return ProductFamilies.otherSizes(currentArticleID: articleID.uuidString, members: members, prices: prices)
    }

    private static func isHTTPS(_ value: String?) -> Bool {
        value.flatMap { URL(string: $0) }?.scheme?.lowercased() == "https"
    }

    /// Load real observations before opening the existing product sheet. Never turn
    /// the RPC summary (which lacks source/conditions) into a PriceObservation.
    public func loadProduct(for hit: ArticleSearchHit) async throws -> GroceryProduct? {
        PriceProductMapper.products(from: try await priceRows(articleID: hit.id)).first
    }

    public func loadProduct(for entry: CatalogEntry) async throws -> GroceryProduct {
        let prices = try await priceRows(articleID: entry.id).map(PriceObservation.init(row:))
        return entry.product(prices: prices)
    }

    private func priceRows(articleID: UUID) async throws -> [PriceRow] {
        let result = try await PagedLoader.loadAll { from, to in
            try Task.checkCancellation()
            var components = URLComponents(url: config.supabaseURL.appendingPathComponent("rest/v1/current_price_observations"),
                                           resolvingAgainstBaseURL: false)
            components?.queryItems = [
                URLQueryItem(name: "select", value: PriceRow.selectColumns),
                URLQueryItem(name: "article_id", value: "eq.\(articleID.uuidString)"),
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
        return result.items
    }

    func request(path: String) -> URLRequest {
        var request = URLRequest(url: config.supabaseURL.appendingPathComponent(path))
        request.timeoutInterval = 15
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(config.anonKey)", forHTTPHeaderField: "Authorization")
        return request
    }

    /// GET with PostgREST query items; shared with the Basics requests (BasicTypes.swift).
    func request(path: String, query: [URLQueryItem]) throws -> URLRequest {
        var components = URLComponents(url: config.supabaseURL.appendingPathComponent(path),
                                       resolvingAgainstBaseURL: false)
        components?.queryItems = query
        guard let url = components?.url else { throw URLError(.badURL) }
        var urlRequest = request(path: path)
        urlRequest.url = url
        return urlRequest
    }

    /// `retryingTimeouts: false`: ohne eigene neue Versuche, wenn der Aufrufer selbst neu versucht (`StartPageLoader`).
    func perform(_ request: URLRequest, retryingTimeouts: Bool = true) async throws -> Data {
        var (data, response) = try await transport(request)
        // Der erste Aufruf nach einer Pause reißt manchmal die Zeitgrenze der Datenbank (57014): nach kurzer Pause
        // noch zweimal versuchen (0,8 s, dann 1,6 s), wie Website (e789681) und Android, statt gleich „nicht geladen“.
        var attempt = 1
        while retryingTimeouts, attempt < 3, Self.isStatementTimeout(status: response.statusCode, body: data) {
            try await Task.sleep(for: timeoutRetryDelay * attempt)
            (data, response) = try await transport(request)
            attempt += 1
        }
        guard (200..<300).contains(response.statusCode) else { throw URLError(.badServerResponse) }
        return data
    }

    /// Fehlerantwort von PostgREST mit Code 57014 (Zeitüberschreitung der Abfrage).
    static func isStatementTimeout(status: Int, body: Data) -> Bool {
        guard !(200..<300).contains(status) else { return false }
        struct Problem: Decodable { let code: String? }
        return (try? JSONDecoder().decode(Problem.self, from: body))?.code == "57014"
    }

    public static func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let session = URLSession(configuration: .ephemeral, delegate: SearchRedirectPolicy(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        return (data, response)
    }

    private struct FamilyKeyRow: Decodable {
        let familyKey: String?
    }

    private struct FamilyRow: Decodable {
        let articleId: UUID
        let `package`: ArticlePackage?
        let packageSize: String?
        let hasPrice: Bool?
        let imageUrl: String?
    }

    private struct FamilyPriceRow: Decodable {
        let articleId: UUID
        let price: FlexibleNumber
        let unitPrice: FlexibleNumber?
        let unit: String?
        let observedAt: Date
    }

        private struct SearchBody: Encodable {
        let q: String
        let maxResults: Int
        enum CodingKeys: String, CodingKey { case q, maxResults = "max_results" }
    }

    private struct CatalogBody: Encodable {
        let term: String
        let categories: [String]?
        let afterName: String?
        let afterArticle: UUID?
        let pageSize: Int
        /// Nur gesetzt, wenn wahr; fehlt der Schlüssel, liefert der Server alle Artikel.
        let onlyPriced: Bool?

        enum CodingKeys: String, CodingKey {
            case term, categories
            case afterName = "after_name", afterArticle = "after_article", pageSize = "page_size"
            case onlyPriced = "only_priced"
        }
    }
}

private final class SearchRedirectPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
