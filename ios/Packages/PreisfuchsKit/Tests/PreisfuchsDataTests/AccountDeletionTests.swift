import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import Testing

@Suite("Konto löschen: HTTP-Vertrag ohne Netzwerk")
struct AccountDeletionTests {
    @Test("RPC delete_my_account mit dem Token des angemeldeten Nutzers")
    func requestContract() async throws {
        let http = AccountDeletionHTTP(config: try deletionConfig(), session: { deletionSession }, transport: { request in
            #expect(request.httpMethod == "POST")
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/delete_my_account")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-token")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            #expect(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            #expect(request.httpBody == Data("{}".utf8))
            return (Data(), try deletionResponse(204))
        })
        try await http.deleteAccount()
    }

    @Test("Ohne gültige Sitzung wird nichts gesendet")
    func requiresSignedInSession() async throws {
        let sessions: [PriceReportSession?] = [
            nil,
            PriceReportSession(accessToken: "user-token", email: nil, isAnonymous: true),
            PriceReportSession(accessToken: " ", email: "user@example.org", isAnonymous: false),
            PriceReportSession(accessToken: "anon-example", email: "user@example.org", isAnonymous: false)
        ]
        for session in sessions {
            let http = AccountDeletionHTTP(config: try deletionConfig(), session: { session }, transport: { _ in
                Issue.record("Ohne Anmeldung darf keine Anfrage gesendet werden")
                throw URLError(.badServerResponse)
            })
            do {
                try await http.deleteAccount()
                Issue.record("Anmeldung hätte verlangt werden müssen")
            } catch {
                #expect(error as? AccountDeletionFailure == .loginRequired)
            }
        }
    }

    @Test("Server- und Verbindungsfehler werden verständlich gemeldet")
    func failures() async throws {
        let cases: [(Int, AccountDeletionFailure)] = [(401, .loginRequired), (403, .loginRequired),
                                                       (400, .server), (500, .server)]
        for (status, expected) in cases {
            let http = AccountDeletionHTTP(config: try deletionConfig(), session: { deletionSession }, transport: { _ in
                (Data(#"{"message":"boom"}"#.utf8), try deletionResponse(status))
            })
            do {
                try await http.deleteAccount()
                Issue.record("Fehler erwartet für Status \(status)")
            } catch {
                #expect(error as? AccountDeletionFailure == expected)
                #expect(!expected.userMessage.isEmpty)
            }
        }
        let offline = AccountDeletionHTTP(config: try deletionConfig(), session: { deletionSession }, transport: { _ in
            throw URLError(.notConnectedToInternet)
        })
        do {
            try await offline.deleteAccount()
            Issue.record("Netzwerkfehler erwartet")
        } catch { #expect(error as? AccountDeletionFailure == .network) }
    }
}

private let deletionSession = PriceReportSession(accessToken: "user-token", email: "user@example.org", isAnonymous: false)

private func deletionConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func deletionResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/rpc/delete_my_account")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}
