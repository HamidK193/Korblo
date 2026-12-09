import Foundation
import PreisfuchsDomain
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Preisalarme über PostgREST mit dem Token des angemeldeten Nutzers (docs/PREISALARME.md).
/// RLS und Spaltenrechte erlauben nur eigene Zeilen und nur `item_id`, `item_name`, `max_price`, `seen_at`.
public struct PriceAlertHTTP: PriceAlertServicing {
    private let config: AppConfig
    private let session: @Sendable () async throws -> PriceReportSession?
    private let transport: PriceReportHTTP.Transport
    private let now: @Sendable () -> Date

    public init(config: AppConfig,
                session: @escaping @Sendable () async throws -> PriceReportSession?,
                transport: @escaping PriceReportHTTP.Transport,
                now: @escaping @Sendable () -> Date = { Date() }) {
        self.config = config
        self.session = session
        self.transport = transport
        self.now = now
    }

    public func loadAlerts() async throws -> [PriceAlert] {
        let data = try await send(path: "rest/v1/rpc/my_price_alerts", method: "POST", body: Data("{}".utf8))
        do { return try PriceAlert.decodeList(data) }
        catch { throw PriceAlertFailure.server }
    }

    public func createAlert(_ draft: PriceAlertDraft) async throws {
        _ = try await send(path: "rest/v1/price_alerts", method: "POST", body: try JSONEncoder().encode(draft))
    }

    public func updateMaxPrice(alertID: UUID, maxPrice: Decimal?) async throws {
        if let maxPrice, !PriceAlarm.isValidTarget(maxPrice) { throw PriceAlertFailure.invalidMaxPrice }
        _ = try await send(path: "rest/v1/price_alerts", method: "PATCH",
                           query: [URLQueryItem(name: "id", value: "eq.\(Self.key(alertID))")],
                           body: try JSONEncoder().encode(MaxPriceBody(maxPrice: maxPrice)))
    }

    /// `seen_at` liegt nach dem neuesten Treffer, auch wenn die Uhr des Geräts nachgeht
    /// (ungelesen = `seen_at < matched_at`; Mikrosekunden des Servers zählen mit).
    public func markSeen(_ alerts: [PriceAlert]) async throws {
        guard !alerts.isEmpty else { return }
        let ids = alerts.map { Self.key($0.id) }.joined(separator: ",")
        let latestMatch = alerts.compactMap(\.matchedAt).max().map { $0.addingTimeInterval(1) }
        let seenAt = max(now(), latestMatch ?? .distantPast)
        _ = try await send(path: "rest/v1/price_alerts", method: "PATCH",
                           query: [URLQueryItem(name: "id", value: "in.(\(ids))")],
                           body: try JSONEncoder().encode(["seen_at": Self.timestamp(seenAt)]))
    }

    public func deleteAlert(id: UUID) async throws {
        _ = try await send(path: "rest/v1/price_alerts", method: "DELETE",
                           query: [URLQueryItem(name: "id", value: "eq.\(Self.key(id))")], body: nil)
    }

    public func registerPushToken(_ token: String, platform: String) async throws {
        let token = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (10...400).contains(token.count), ["expo", "apns", "fcm"].contains(platform) else {
            throw PriceAlertFailure.server
        }
        _ = try await send(path: "rest/v1/rpc/register_push_token", method: "POST",
                           body: try JSONEncoder().encode(["p_token": token, "p_platform": platform]))
    }

    /// APNs-Gerätetoken als Hex-Text, wie ihn der Versand braucht.
    public static func hexToken(_ data: Data) -> String {
        data.map { String(format: "%02x", $0) }.joined()
    }

    static func key(_ id: UUID) -> String { id.uuidString.lowercased() }

    static func timestamp(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }

    private func send(path: String, method: String, query: [URLQueryItem] = [], body: Data?) async throws -> Data {
        let current = try await signedInSession()
        var url = config.supabaseURL.appendingPathComponent(path)
        if !query.isEmpty, var components = URLComponents(url: url, resolvingAgainstBaseURL: false) {
            components.queryItems = query
            if let withQuery = components.url { url = withQuery }
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 30
        request.setValue("Bearer \(current.accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if method != "POST" || !path.contains("/rpc/") {
            request.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        }
        request.httpBody = body

        let data: Data
        let response: HTTPURLResponse
        do { (data, response) = try await transport(request) }
        catch is CancellationError { throw CancellationError() }
        catch { throw PriceAlertFailure.network }
        if (200..<300).contains(response.statusCode) { return data }
        let error = try? JSONDecoder().decode(ErrorBody.self, from: data)
        throw PriceAlertFailure.failure(message: error?.message ?? "", code: error?.code, status: response.statusCode)
    }

    private func signedInSession() async throws -> PriceReportSession {
        let current: PriceReportSession?
        do { current = try await session() }
        catch is CancellationError { throw CancellationError() }
        catch is URLError { throw PriceAlertFailure.network }
        catch { throw PriceAlertFailure.loginRequired }
        guard let current, !current.isAnonymous,
              !current.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              current.accessToken != config.anonKey else { throw PriceAlertFailure.loginRequired }
        return current
    }

    private struct MaxPriceBody: Encodable {
        let maxPrice: Decimal?

        enum CodingKeys: String, CodingKey { case maxPrice = "max_price" }

        func encode(to encoder: Encoder) throws {
            var values = encoder.container(keyedBy: CodingKeys.self)
            // Explizit null: zurück zu „günstiger als heute“.
            try values.encode(maxPrice, forKey: .maxPrice)
        }
    }

    private struct ErrorBody: Decodable {
        let message: String?
        let code: String?
    }
}
