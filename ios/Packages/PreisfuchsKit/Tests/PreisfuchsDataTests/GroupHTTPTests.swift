import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import Testing

@Suite("Gruppen: Anfragen ohne Netzwerk, Einladungslink und Fehler")
struct GroupHTTPTests {
    @Test("Übersicht: Gruppen ohne persönlichen Haushalt, Mitglieder und Grenzen")
    func overview() async throws {
        let http = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.httpMethod == (request.url?.path.contains("/rpc/") == true ? "POST" : "GET"))
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-token")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            switch request.url?.path {
            case "/rest/v1/households":
                #expect(request.url?.query?.contains("select=id,name,kind,emoji") == true)
                return (Data(householdsBody.utf8), try groupResponse(200))
            case "/rest/v1/household_members":
                #expect(request.url?.query?.contains("order=joined_at") == true)
                return (Data(membersBody.utf8), try groupResponse(200))
            case "/rest/v1/rpc/my_household_limits":
                return (Data(limitsBody.utf8), try groupResponse(200))
            default:
                Issue.record("Unerwartete Anfrage \(request.url?.absoluteString ?? "")")
                return (Data(), try groupResponse(404))
            }
        })
        let overview = try await http.overview()
        #expect(overview.households.map(\.name) == ["Mein Haushalt"])
        #expect(overview.households.first?.kindLabel == "Familie")
        #expect(overview.members.count == 2)
        #expect(overview.partners(in: family, excluding: me).map(\.displayName) == ["Anna"])
        #expect(overview.displayName(of: anna, in: family) == "Anna")
        #expect(overview.members(of: family).first?.isAdmin == true)
        let limit = try #require(overview.limits[family])
        #expect(!limit.plus && limit.members == 2 && limit.memberLimit == 2 && limit.listLimit == 1)
        #expect(overview.restrictedLiveLists == [family: liveList])
        #expect(overview.isFull(family))
    }

    @Test("Gruppe anlegen, einladen, Vorschau, beitreten, verlassen und Namen ändern nach Vertrag")
    func writeRequests() async throws {
        let create = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/create_household")
            #expect(request.httpMethod == "POST")
            let body = try jsonBody(request)
            #expect(body == ["p_name": "Mein Haushalt", "p_kind": "familie", "p_emoji": "🏠", "p_display_name": "Ich"])
            return (Data(#""\#(family.uuidString.lowercased())""#.utf8), try groupResponse(200))
        })
        #expect(try await create.createGroup(name: "  ", displayName: "") == family)

        let invite = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.url?.path == "/rest/v1/rpc/create_household_invite")
            #expect(try jsonBody(request) == ["p_household": family.uuidString.lowercased()])
            return (Data(#""ABCD2345""#.utf8), try groupResponse(200))
        })
        #expect(try await invite.createInvite(householdID: family) == "ABCD2345")

        let preview = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(try jsonBody(request) == ["p_code": "ABCD2345"])
            return (Data(previewBody.utf8), try groupResponse(200))
        })
        let found = try #require(try await preview.previewInvite(code: "abcd-2345"))
        #expect(found.name == "Mein Haushalt" && found.memberCount == 1 && found.householdID == family)
        let unknown = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { _ in
            (Data("[]".utf8), try groupResponse(200))
        })
        #expect(try await unknown.previewInvite(code: "ABCD2345") == nil)
        await #expect(throws: GroupFailure.invalidCode) { _ = try await unknown.previewInvite(code: "ABC") }

        let join = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.url?.path == "/rest/v1/rpc/join_household")
            #expect(try jsonBody(request) == ["p_code": "ABCD2345", "p_display_name": "Anna"])
            return (Data(#""\#(family.uuidString)""#.utf8), try groupResponse(200))
        })
        #expect(try await join.join(code: "https://korblo.de/app/?einladung=abcd2345", displayName: " Anna ") == family)

        let leave = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.url?.path == "/rest/v1/rpc/leave_household")
            #expect(try jsonBody(request) == ["p_household": family.uuidString.lowercased()])
            return (Data(), try groupResponse(204))
        })
        try await leave.leave(householdID: family)

        let rename = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { request in
            #expect(request.httpMethod == "PATCH")
            #expect(request.url?.path == "/rest/v1/household_members")
            #expect(request.url?.query?.contains("household_id=eq.\(family.uuidString.lowercased())") == true)
            #expect(request.url?.query?.contains("user_id=eq.\(me.uuidString.lowercased())") == true)
            #expect(request.value(forHTTPHeaderField: "Prefer") == "return=minimal")
            #expect(try jsonBody(request) == ["display_name": "Hamid"])
            return (Data(), try groupResponse(204))
        })
        try await rename.rename(householdID: family, userID: me, displayName: "Hamid")
    }

    @Test("Plus-Grenze, falscher Code, volle Gruppe, fehlende Anmeldung und kein Netz")
    func errors() async throws {
        func failing(_ message: String, status: Int = 400) throws -> GroupHTTP {
            GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { _ in
                (Data(#"{"code":"P0001","message":"\#(message)","details":null,"hint":null}"#.utf8),
                 try groupResponse(status))
            })
        }
        await #expect(throws: GroupFailure.plusRequired) { _ = try await failing("plus_required").createInvite(householdID: family) }
        await #expect(throws: GroupFailure.tooManyGroups) {
            _ = try await failing("too many groups").createGroup(name: "WG", displayName: "Anna")
        }
        await #expect(throws: GroupFailure.invalidCode) {
            _ = try await failing("invalid or expired code").join(code: "ABCD2345", displayName: "Anna")
        }
        await #expect(throws: GroupFailure.householdFull) {
            _ = try await failing("household full").join(code: "ABCD2345", displayName: "Anna")
        }
        await #expect(throws: GroupFailure.loginRequired) { _ = try await failing("JWT expired", status: 401).overview() }

        let anonymous = PriceReportSession(accessToken: "user-token", email: nil, isAnonymous: true)
        let signedOut = GroupHTTP(config: try groupConfig(), session: { anonymous }, transport: { _ in
            Issue.record("Transport darf ohne Anmeldung nicht laufen")
            throw URLError(.badServerResponse)
        })
        await #expect(throws: GroupFailure.loginRequired) { _ = try await signedOut.overview() }

        let offline = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { _ in
            throw URLError(.notConnectedToInternet)
        })
        await #expect(throws: GroupFailure.network) { _ = try await offline.createInvite(householdID: family) }

        let garbage = GroupHTTP(config: try groupConfig(), session: { validGroupSession }, transport: { _ in
            (Data("<html>".utf8), try groupResponse(200))
        })
        await #expect(throws: GroupFailure.server) { _ = try await garbage.createInvite(householdID: family) }
        #expect(GroupFailure.plusRequired.showsPlusLink)
        #expect(GroupFailure.plusRequired.userMessage.contains("Kostenlos sind 1 Gruppe mit 2 Personen"))
    }

    @Test("Einladungslink zur nativen App und manuelle Eingabe aus Code oder Link")
    func inviteLink() {
        #expect(GroupInvite.link(code: "ABCD2345")?.absoluteString == "https://korblo.de/einladung/?einladung=ABCD2345")
        #expect(GroupInvite.link(code: "ABC") == nil)
        #expect(GroupInvite.code(from: " abcd-2345 ") == "ABCD2345")
        #expect(GroupInvite.code(from: "https://korblo.de/app/?einladung=wxyz6789&app=1") == "WXYZ6789")
        #expect(GroupInvite.code(from: "ABCD23456789") == "ABCD2345")
        #expect(!GroupInvite.isComplete("ABCD234"))
        let message = GroupInvite.message(groupName: "Mein Haushalt", code: "ABCD2345")
        #expect(message.contains("„Mein Haushalt“"))
        #expect(message.contains("https://korblo.de/einladung/?einladung=ABCD2345"))
        #expect(message.contains("Code ABCD2345"))
    }

    @Test("Nur vollständige Einladungen der beiden Korblo-Pfade öffnen den nativen Beitritt")
    func strictUniversalLink() throws {
        for path in ["/einladung/", "/app/"] {
            let url = try #require(URL(string: "https://korblo.de\(path)?einladung=abcd2345"))
            #expect(GroupInvite.universalLinkCode(url) == "ABCD2345")
        }
        let rejected = [
            "https://korblo.de/app/",
            "https://korblo.de/einladung/?einladung=ABCD234",
            "https://korblo.de/einladung/?einladung=ABCD23456",
            "https://korblo.de/einladung/?einladung=ABCD-345",
            "https://korblo.de/einladung/?einladung=ABCD234%35",
            "https://korblo.de/einladung/?einladung=ABCD2345&einladung=EFGH6789",
            "https://korblo.de/app/?einladung=ABCD2345&foo=1",
            "https://korblo.de/einladung/?einladung=ABCD2345#gruppe",
            "https://korblo.de/andere/?einladung=ABCD2345",
            "https://korblo.de/einladung%2F?einladung=ABCD2345",
            "https://korblo.de:443/einladung/?einladung=ABCD2345",
            "https://korblo.de:/einladung/?einladung=ABCD2345",
            "https://korblo.de@beispiel.de/einladung/?einladung=ABCD2345",
            "https://beispiel@korblo.de/einladung/?einladung=ABCD2345",
            "https://korblo.de.beispiel.de/einladung/?einladung=ABCD2345",
            "http://korblo.de/einladung/?einladung=ABCD2345",
        ]
        for value in rejected {
            let url = try #require(URL(string: value))
            #expect(GroupInvite.universalLinkCode(url) == nil)
        }
    }

    @Test("Name in der Gruppe aus der E-Mail-Adresse, ohne weitergeleitete Apple-Adressen")
    func displayName() {
        #expect(GroupDefaults.displayName(email: "anna.berg@example.org") == "anna.berg")
        #expect(GroupDefaults.displayName(email: "x7f9k2@privaterelay.appleid.com") == "Ich")
        #expect(GroupDefaults.displayName(email: nil) == "Ich")
        #expect(GroupDefaults.displayName(email: String(repeating: "a", count: 40) + "@example.org").count == 30)
    }
}

private let me = UUID(uuidString: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")!
private let anna = UUID(uuidString: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")!
private let family = UUID(uuidString: "11111111-1111-4111-8111-111111111111")!
private let personal = UUID(uuidString: "22222222-2222-4222-8222-222222222222")!
private let liveList = UUID(uuidString: "33333333-3333-4333-8333-333333333333")!

private let validGroupSession = PriceReportSession(accessToken: "user-token", email: "user@example.org",
                                                   isAnonymous: false, userID: me)

private let householdsBody = """
[{"id": "\(personal.uuidString.lowercased())", "name": "Meine Listen", "kind": "privat", "emoji": "🧺"},
 {"id": "\(family.uuidString.lowercased())", "name": "Mein Haushalt", "kind": "familie", "emoji": "🏠"}]
"""

private let membersBody = """
[{"household_id": "\(personal.uuidString.lowercased())", "user_id": "\(me.uuidString.lowercased())",
  "display_name": "hamid", "role": "admin"},
 {"household_id": "\(family.uuidString.lowercased())", "user_id": "\(me.uuidString.lowercased())",
  "display_name": "hamid", "role": "admin"},
 {"household_id": "\(family.uuidString.lowercased())", "user_id": "\(anna.uuidString.lowercased())",
  "display_name": "Anna", "role": "mitglied"}]
"""

private let limitsBody = """
[{"household_id": "\(family.uuidString.lowercased())", "plus": false, "members": 2, "member_limit": 2,
  "lists": "3", "list_limit": 1, "live_list_id": "\(liveList.uuidString.lowercased())"}]
"""

private let previewBody = """
[{"household_id": "\(family.uuidString.lowercased())", "name": "Mein Haushalt", "kind": "familie",
  "emoji": "🏠", "member_count": 1}]
"""

private func groupConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func groupResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/households")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}

private func jsonBody(_ request: URLRequest) throws -> [String: String] {
    let data = try #require(request.httpBody)
    return try #require(JSONSerialization.jsonObject(with: data) as? [String: String])
}
