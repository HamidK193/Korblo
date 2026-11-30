import Foundation

/// Local basket arithmetic. Totals describe observations, possibly from different branches.
public struct BasketComparison: Sendable {
    public struct Line: Identifiable, Sendable {
        public let product: GroceryProduct
        public let observation: PriceObservation
        public let quantity: Int
        public var id: String { product.id }
        public var total: Decimal { observation.price * Decimal(quantity) }
    }

    public struct Market: Identifiable, Sendable {
        public let id: String
        public let retailer: String
        public let lines: [Line]
        public let missingProducts: [GroceryProduct]
        public var total: Decimal { lines.reduce(0) { $0 + $1.total } }
        public var productCount: Int { lines.count + missingProducts.count }
        public var isComplete: Bool { productCount > 0 && missingProducts.isEmpty }
    }

    public let markets: [Market]
    /// Includes tied winners; an empty or partial basket never has a winner.
    public var cheapestCompleteMarketIDs: Set<String> {
        guard let minimum = markets.filter(\.isComplete).map(\.total).min() else { return [] }
        return Set(markets.filter { $0.isComplete && $0.total == minimum }.map(\.id))
    }

    /// Quantities count packages, coverage counts distinct articles. Invalid quantities use one package.
    public static func calculate(
        products: [GroceryProduct], quantities: [String: Int] = [:], now: Date = .now
    ) -> BasketComparison {
        let unique = Dictionary(products.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
            .values.sorted { $0.id < $1.id }
        let estimates = BasketEstimate.calculate(products: unique, now: now)
        let markets = estimates.map { estimate in
            let pricedIDs = Set(estimate.lines.map(\.id))
            return Market(
                id: estimate.id, retailer: estimate.retailer,
                lines: estimate.lines.map {
                    Line(product: $0.product, observation: $0.observation,
                         quantity: max(1, quantities[$0.product.id] ?? 1))
                },
                missingProducts: unique.filter { !pricedIDs.contains($0.id) }
            )
        }.sorted {
            if $0.isComplete != $1.isComplete { return $0.isComplete }
            if $0.total != $1.total { return $0.total < $1.total }
            return $0.id < $1.id
        }
        return BasketComparison(markets: markets)
    }
}
