import Foundation
import PreisfuchsData

struct PlusStatus: Decodable, Equatable, Sendable {
    let active: Bool
    let source: String?
    let until: Date?

    var confirmsSubscription: Bool { active && source == "abo" }
}

protocol PlusStatusServing: Sendable {
    func verifySession(for accountID: UUID) async throws
    func purchaseEnabled(for accountID: UUID) async throws -> Bool
    func status(for accountID: UUID, refresh: Bool) async throws -> PlusStatus
}

struct SupabasePlusService: PlusStatusServing {
    let config: AppConfig
    let session: @Sendable () async throws -> PriceReportSession?
    var transport = SupabaseUserRequests.transport

    func verifySession(for accountID: UUID) async throws {
        _ = try await token(for: accountID)
    }

    func purchaseEnabled(for accountID: UUID) async throws -> Bool {
        let data = try await post("rest/v1/rpc/plus_purchase_enabled", for: accountID)
        return try JSONDecoder().decode(Bool.self, from: data)
    }

    func status(for accountID: UUID, refresh: Bool) async throws -> PlusStatus {
        let path = refresh ? "functions/v1/plus-refresh" : "rest/v1/rpc/my_plus"
        let data = try await post(path, for: accountID)
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { input in
            let value = try input.singleValueContainer()
            let timestamp = try value.decode(String.self)
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions.insert(.withFractionalSeconds)
            if let date = formatter.date(from: timestamp) { return date }
            formatter.formatOptions.remove(.withFractionalSeconds)
            guard let date = formatter.date(from: timestamp) else {
                throw DecodingError.dataCorruptedError(in: value, debugDescription: "Invalid Plus expiry")
            }
            return date
        }
        return try decoder.decode(PlusStatus.self, from: data)
    }

    private func post(_ path: String, for accountID: UUID) async throws -> Data {
        let token = try await token(for: accountID)
        var request = URLRequest(url: config.supabaseURL.appending(path: path))
        request.httpMethod = "POST"
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{}".utf8)
        let (data, response) = try await transport(request)
        guard (200..<300).contains(response.statusCode) else { throw URLError(.badServerResponse) }
        return data
    }

    private func token(for accountID: UUID) async throws -> String {
        guard let session = try await session(), !session.isAnonymous,
              session.userID == accountID, !session.accessToken.isEmpty else {
            throw PlusPurchaseError.accountChanged
        }
        return session.accessToken
    }
}
