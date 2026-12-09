import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum AccountDeletionFailure: Error, Equatable, Sendable {
    case loginRequired, network, server

    public var userMessage: String {
        switch self {
        case .loginRequired: "Bitte melde dich erneut mit deinem E-Mail-Code an und lösche das Konto dann noch einmal."
        case .network: "Keine Verbindung. Dein Konto wurde nicht gelöscht. Prüfe deine Internetverbindung."
        case .server: "Dein Konto konnte gerade nicht gelöscht werden. Bitte versuche es später erneut."
        }
    }
}

/// RPC `delete_my_account` with the signed-in user's token: leaves all groups, then removes the auth user.
public struct AccountDeletionHTTP: Sendable {
    private let config: AppConfig
    private let session: @Sendable () async throws -> PriceReportSession?
    private let transport: PriceReportHTTP.Transport

    public init(config: AppConfig,
                session: @escaping @Sendable () async throws -> PriceReportSession?,
                transport: @escaping PriceReportHTTP.Transport) {
        self.config = config
        self.session = session
        self.transport = transport
    }

    public func deleteAccount() async throws {
        let current: PriceReportSession?
        do { current = try await session() }
        catch is CancellationError { throw CancellationError() }
        catch is URLError { throw AccountDeletionFailure.network }
        catch { throw AccountDeletionFailure.loginRequired }
        guard let current, !current.isAnonymous,
              !current.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              current.accessToken != config.anonKey else { throw AccountDeletionFailure.loginRequired }

        var request = URLRequest(url: config.supabaseURL.appendingPathComponent("rest/v1/rpc/delete_my_account"))
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("Bearer \(current.accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{}".utf8)
        let response: HTTPURLResponse
        do { response = try await transport(request).1 }
        catch is CancellationError { throw CancellationError() }
        catch { throw AccountDeletionFailure.network }

        switch response.statusCode {
        case 200...299: return
        case 401, 403: throw AccountDeletionFailure.loginRequired
        default: throw AccountDeletionFailure.server
        }
    }
}
