import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Gruppen über PostgREST mit dem Token des angemeldeten Nutzers: dieselben Tabellen und RPCs wie Android
/// (mobile/src/lib/family.ts) und Web. RLS zeigt nur eigene Gruppen; Grenzen ohne Plus setzt der Server durch
/// (Fehler `plus_required`).
public struct GroupHTTP: GroupServicing {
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

    public func overview() async throws -> GroupOverview {
        let households: [Household] = try Self.decode(try await send(
            "rest/v1/households", method: "GET",
            query: [URLQueryItem(name: "select", value: "id,name,kind,emoji"),
                    URLQueryItem(name: "order", value: "created_at")]))
        let members: [HouseholdMember] = try Self.decode(try await send(
            "rest/v1/household_members", method: "GET",
            query: [URLQueryItem(name: "select", value: "household_id,user_id,display_name,role"),
                    URLQueryItem(name: "order", value: "joined_at")]))
        let limits: [HouseholdLimit] = try Self.decode(try await rpc("my_household_limits", [:]))
        return GroupOverview(households: households, members: members,
                             limits: Dictionary(limits.map { ($0.householdID, $0) }, uniquingKeysWith: { first, _ in first }))
    }

    public func createGroup(name: String, displayName: String) async throws -> UUID {
        let data = try await rpc("create_household", [
            "p_name": Self.clean(name, limit: 40, fallback: GroupDefaults.householdName),
            "p_kind": GroupDefaults.kind,
            "p_emoji": GroupDefaults.emoji,
            "p_display_name": Self.clean(displayName, limit: 30, fallback: "Ich"),
        ])
        return try Self.uuid(data)
    }

    public func createInvite(householdID: UUID) async throws -> String {
        let data = try await rpc("create_household_invite", ["p_household": Self.key(householdID)])
        let code = GroupInvite.code(from: try Self.string(data))
        guard GroupInvite.isComplete(code) else { throw GroupFailure.server }
        return code
    }

    public func previewInvite(code: String) async throws -> InvitePreview? {
        let clean = GroupInvite.code(from: code)
        guard GroupInvite.isComplete(clean) else { throw GroupFailure.invalidCode }
        let rows: [PreviewRow] = try Self.decode(try await rpc("preview_household_invite", ["p_code": clean]))
        return rows.first.map { row in
            InvitePreview(householdID: row.householdID, name: row.name, kind: row.kind, emoji: row.emoji,
                          memberCount: NSDecimalNumber(decimal: row.memberCount.value).intValue)
        }
    }

    public func join(code: String, displayName: String) async throws -> UUID {
        let clean = GroupInvite.code(from: code)
        guard GroupInvite.isComplete(clean) else { throw GroupFailure.invalidCode }
        let data = try await rpc("join_household", [
            "p_code": clean,
            "p_display_name": Self.clean(displayName, limit: 30, fallback: "Ich"),
        ])
        return try Self.uuid(data)
    }

    public func leave(householdID: UUID) async throws {
        _ = try await rpc("leave_household", ["p_household": Self.key(householdID)])
    }

    public func rename(householdID: UUID, userID: UUID, displayName: String) async throws {
        let body = try JSONEncoder().encode(["display_name": Self.clean(displayName, limit: 30, fallback: "Ich")])
        _ = try await send("rest/v1/household_members", method: "PATCH",
                           query: [URLQueryItem(name: "household_id", value: "eq.\(Self.key(householdID))"),
                                   URLQueryItem(name: "user_id", value: "eq.\(Self.key(userID))")],
                           body: body)
    }

    // MARK: Anfragen

    static func key(_ id: UUID) -> String { id.uuidString.lowercased() }

    /// Getrimmt, gekürzt auf die Spaltengrenze; leer → Ersatz.
    static func clean(_ text: String, limit: Int, fallback: String) -> String {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? fallback : String(trimmed.prefix(limit)).trimmingCharacters(in: .whitespaces)
    }

    private func rpc(_ name: String, _ parameters: [String: String]) async throws -> Data {
        try await send("rest/v1/rpc/\(name)", method: "POST", body: try JSONEncoder().encode(parameters))
    }

    private func send(_ path: String, method: String, query: [URLQueryItem] = [], body: Data? = nil) async throws -> Data {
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
        if method == "PATCH" { request.setValue("return=minimal", forHTTPHeaderField: "Prefer") }
        request.httpBody = body

        let data: Data
        let response: HTTPURLResponse
        do { (data, response) = try await transport(request) }
        catch is CancellationError { throw CancellationError() }
        catch { throw GroupFailure.network }
        if (200..<300).contains(response.statusCode) { return data }
        let error = try? JSONDecoder().decode(ErrorBody.self, from: data)
        throw GroupFailure.failure(message: error?.message ?? "", code: error?.code, status: response.statusCode)
    }

    private func signedInSession() async throws -> PriceReportSession {
        let current: PriceReportSession?
        do { current = try await session() }
        catch is CancellationError { throw CancellationError() }
        catch is URLError { throw GroupFailure.network }
        catch { throw GroupFailure.loginRequired }
        guard let current, !current.isAnonymous,
              !current.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              current.accessToken != config.anonKey else { throw GroupFailure.loginRequired }
        return current
    }

    // MARK: Antworten

    private static func decode<Value: Decodable>(_ data: Data) throws -> Value {
        do { return try JSONDecoder().decode(Value.self, from: data) }
        catch { throw GroupFailure.server }
    }

    /// Text-Antwort einer RPC (`"ABCD2345"` oder eine UUID als JSON-Text).
    private static func string(_ data: Data) throws -> String {
        guard let value = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]) as? String else {
            throw GroupFailure.server
        }
        return value
    }

    private static func uuid(_ data: Data) throws -> UUID {
        guard let id = UUID(uuidString: try string(data)) else { throw GroupFailure.server }
        return id
    }

    private struct PreviewRow: Decodable {
        let householdID: UUID
        let name: String
        let kind: String
        let emoji: String
        let memberCount: FlexibleNumber

        enum CodingKeys: String, CodingKey {
            case householdID = "household_id", name, kind, emoji, memberCount = "member_count"
        }
    }

    private struct ErrorBody: Decodable {
        let message: String?
        let code: String?
    }
}
