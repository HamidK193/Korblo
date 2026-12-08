import Foundation

/// Reihenfolge der Angebote (wie `compareOffers` in `mobile/src/lib/pricing.ts`).
/// „Neueste zuerst“ ist der Standard (Betreiberentscheidung 08.12.2026).
public enum OfferSort: String, CaseIterable, Sendable {
    case newest = "Neueste zuerst"
    case discount = "Höchster Rabatt"

    /// Das Angebot eines Produkts: der günstigste gültige Aktionspreis.
    public static func deal(for product: GroceryProduct, now: Date = .now) -> PriceObservation? {
        product.comparisonPrices(now: now).first { $0.offerType == "sale" }
    }

    /// Rabatt in ganzen Prozent gegenüber dem regulären Preis, sonst nil.
    public static func discountPercent(_ observation: PriceObservation) -> Int? {
        guard let regular = observation.regularPrice, regular > observation.price else { return nil }
        let percent = NSDecimalNumber(decimal: (1 - observation.price / regular) * 100).doubleValue
        return Int(percent.rounded())
    }

    /// Neueste zuerst: nach Beobachtungstag absteigend, am selben Tag der höhere Rabatt.
    /// Höchster Rabatt: nach Rabatt, bei Gleichstand das neuere Angebot. Danach nach Name.
    public func sorted(_ products: [GroceryProduct], now: Date = .now, calendar: Calendar = .preisfuchs) -> [GroceryProduct] {
        let keyed = products.map { product -> (product: GroceryProduct, day: Date, discount: Int) in
            let deal = Self.deal(for: product, now: now)
            return (
                product,
                deal.map { calendar.startOfDay(for: $0.observedAt) } ?? .distantPast,
                deal.flatMap(Self.discountPercent) ?? 0
            )
        }
        return keyed.sorted { left, right in
            let primaryEqual = self == .newest ? left.day == right.day : left.discount == right.discount
            if !primaryEqual {
                return self == .newest ? left.day > right.day : left.discount > right.discount
            }
            if self == .newest, left.discount != right.discount { return left.discount > right.discount }
            if self == .discount, left.day != right.day { return left.day > right.day }
            let order = left.product.name.localizedStandardCompare(right.product.name)
            return order == .orderedSame ? left.product.id < right.product.id : order == .orderedAscending
        }.map(\.product)
    }
}
