import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Supabase

struct SupabasePriceService: PriceServicing {
    let client: SupabaseClient

    func loadCurrentPrices() async throws -> PriceSnapshot {
        let pageResult = try await PagedLoader.loadAll { from, to in
            let response = try await client
                .from("current_price_observations")
                .select(PriceRow.selectColumns)
                .order("id")
                .range(from: from, to: to)
                .execute()
            return try PriceDecoding.makeDecoder().decode([PriceRow].self, from: response.data)
        }

        let products = PriceProductMapper.products(from: pageResult.items)
        let catalog = await loadCatalogEntries(ids: products.map(\.id))
        try Task.checkCancellation()
        return PriceSnapshot(
            products: products.map { product in
                catalog[product.id.lowercased()]?.product(prices: product.prices) ?? product
            },
            loadedAt: .now,
            truncated: pageResult.truncated,
            origin: .live
        )
    }

    private func loadCatalogEntries(ids: [String]) async -> [String: CatalogEntry] {
        var result: [String: CatalogEntry] = [:]
        for start in stride(from: 0, to: ids.count, by: 50) {
            guard !Task.isCancelled else { break }
            do {
                let response = try await client
                    .from("public_catalog_articles")
                    .select()
                    .in("article_id", values: Array(ids[start..<min(start + 50, ids.count)]))
                    .execute()
                for entry in try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: response.data) {
                    result[entry.id.uuidString.lowercased()] = entry
                }
            } catch {
                // Prices remain usable when catalog metadata is temporarily unavailable.
                break
            }
        }
        return result
    }
}
