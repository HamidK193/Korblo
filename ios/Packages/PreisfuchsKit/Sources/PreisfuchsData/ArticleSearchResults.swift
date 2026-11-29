import Foundation
import Observation

public enum ArticleSearchMerge {
    /// Local GroceryProduct IDs are article UUIDs. Legacy/demo IDs can instead
    /// be product IDs. Keep both namespaces separate and also compare GTINs.
    public static func additionalHits(_ hits: [ArticleSearchHit], localArticleIDs: Set<String> = [],
                                      localProductIDs: Set<String> = [], localGTINs: Set<String> = []) -> [ArticleSearchHit] {
        var articles = Set(localArticleIDs.map { $0.lowercased() })
        var products = localProductIDs
        var gtins = localGTINs
        // Seed aliases before iterating, even when the local article ranks last.
        for hit in hits where articles.contains(hit.articleId.uuidString.lowercased())
            || products.contains(hit.productId) || hit.gtin.map({ gtins.contains($0) }) == true {
            products.insert(hit.productId)
            if let gtin = hit.gtin { gtins.insert(gtin) }
        }
        return hits.filter { hit in
            let duplicate = articles.contains(hit.articleId.uuidString.lowercased())
                || products.contains(hit.productId) || hit.gtin.map({ gtins.contains($0) }) == true
            articles.insert(hit.articleId.uuidString.lowercased())
            products.insert(hit.productId)
            if let gtin = hit.gtin { gtins.insert(gtin) }
            return !duplicate
        }
    }
}

/// UI-owned search state, shared with package tests so cancellation and response
/// ordering can be checked without importing the app or using a real network.
@MainActor
@Observable
public final class ArticleSearchResults {
    public private(set) var hits: [ArticleSearchHit] = []
    @ObservationIgnored private let service: (any ArticleSearchServicing)?
    @ObservationIgnored private let pause: @Sendable () async throws -> Void
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private var generation = UUID()

    public init(service: (any ArticleSearchServicing)?,
                pause: @escaping @Sendable () async throws -> Void = { try await Task.sleep(for: .milliseconds(300)) }) {
        self.service = service
        self.pause = pause
    }

    deinit { task?.cancel() }

    @discardableResult
    public func update(_ query: String) -> Task<Void, Never>? {
        task?.cancel()
        task = nil
        generation = UUID()
        hits = []
        guard let service, ArticleSearchQuery().build(query) != nil else { return nil }
        let token = generation
        let pause = pause
        task = Task { [weak self] in
            do {
                try await pause()
                try Task.checkCancellation()
                let hits = try await service.search(query, limit: 30)
                try Task.checkCancellation()
                guard let self, self.generation == token else { return }
                self.hits = hits
            } catch {
                // Local results remain usable offline, on cancellation and on errors.
            }
        }
        return task
    }
}
