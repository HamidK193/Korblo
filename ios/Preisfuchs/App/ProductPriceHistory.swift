import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Supabase

struct ProductPriceHistory: Sendable {
    let observations: [PriceObservation]
    let truncated: Bool
}

extension SupabasePriceService {
    /// The current-price view intentionally deduplicates observations. History uses
    /// the existing public table; its RLS still limits results to published prices.
    func loadPriceHistory(productID: String, now: Date = .now) async throws -> ProductPriceHistory {
        guard let articleID = UUID(uuidString: productID) else {
            throw PriceHistoryLoadError.invalidProduct
        }
        let calendar = Calendar.preisfuchs
        let today = calendar.startOfDay(for: now)
        guard let start = calendar.date(byAdding: .day, value: -89, to: today) else {
            throw PriceHistoryLoadError.invalidWindow
        }
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let startString = formatter.string(from: start)
        let endString = formatter.string(from: now)
        let result = try await PagedLoader.loadAll { from, to in
            try Task.checkCancellation()
            let response = try await client.from("price_observations")
                .select(HistoryObservationRow.selectColumns)
                .eq("article_id", value: articleID.uuidString)
                .eq("country_code", value: "DE")
                .eq("price_basis", value: "pack")
                .gte("observed_at", value: startString)
                .lte("observed_at", value: endString)
                .order("observed_at", ascending: false)
                .order("id")
                .range(from: from, to: to)
                .execute()
            return try PriceDecoding.makeDecoder().decode([HistoryObservationRow].self, from: response.data)
        }
        try Task.checkCancellation()
        return ProductPriceHistory(observations: result.items.map(\.observation), truncated: result.truncated)
    }
}

private enum PriceHistoryLoadError: Error {
    case invalidProduct
    case invalidWindow
}

private struct HistoryObservationRow: Decodable, Sendable {
    static let selectColumns = [
        "id", "retailer_name", "price", "observed_at", "source", "source_license", "source_url",
        "location_label", "region", "offer_type", "requires_app", "is_personalized", "valid_from",
        "valid_until", "confidence", "app_name", "coupon_activation_required"
    ].joined(separator: ",")

    let id: UUID
    let retailerName: String
    let price: FlexibleNumber
    let observedAt: Date
    let source: String?
    let sourceLicense: String?
    let sourceUrl: String?
    let locationLabel: String?
    let region: String?
    let offerType: String?
    let requiresApp: Bool?
    let isPersonalized: Bool?
    let validFrom: LocalDate?
    let validUntil: LocalDate?
    let confidence: FlexibleNumber?
    let appName: String?
    let couponActivationRequired: Bool?

    var observation: PriceObservation {
        let sourceName = source == "Preisfuchs Nutzermeldung" ? "Community" : (source ?? "Unbekannte Quelle")
        return PriceObservation(
            id: id.uuidString,
            retailer: retailerName,
            storeLocation: locationLabel ?? region ?? "Deutschland",
            price: price.value,
            observedAt: observedAt,
            source: sourceName,
            sourceDetail: sourceLicense ?? sourceUrl ?? sourceName,
            confidence: confidence.map { NSDecimalNumber(decimal: $0.value).doubleValue } ?? 0,
            offerType: offerType,
            requiresApp: requiresApp,
            appName: appName,
            couponActivationRequired: couponActivationRequired,
            personalized: isPersonalized,
            validFrom: validFrom,
            validUntil: validUntil
        )
    }
}
