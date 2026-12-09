import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Preisalarme: Zeilen, Texte, Fehler und Anfragen ohne Netzwerk")
struct PriceAlertTests {
    @Test("my_price_alerts wird gelesen (Zahlen als Zahl oder Text, Mikrosekunden)")
    func decodeRows() throws {
        let alerts = try PriceAlert.decodeList(Data(alertRowsBody.utf8))
        #expect(alerts.count == 2)
        let butter = alerts[0]
        #expect(butter.id == UUID(uuidString: "11111111-1111-4111-8111-111111111111"))
        #expect(butter.itemID == "butter_250")
        #expect(butter.isBasic)
        #expect(butter.maxPrice == nil)
        #expect(butter.baselinePrice == Decimal(string: "1.79"))
        #expect(butter.bestPrice == Decimal(string: "1.59"))
        #expect(butter.bestRetailer == "Lidl")
        #expect(butter.matchPrice == Decimal(string: "1.59"))
        #expect(butter.hasMatch)
        #expect(butter.unread)
        #expect(!butter.paused)
        #expect(butter.matchedAt != nil)
        #expect(butter.matchObservedAt.map(PriceAlertText.shortDate) == "08.12.26")

        let oats = alerts[1]
        #expect(!oats.isBasic)
        #expect(oats.maxPrice == Decimal(string: "0.99"))
        #expect(oats.bestPrice == nil)
        #expect(oats.bestObservedAt == nil)
        #expect(!oats.hasMatch)
        #expect(oats.paused)
        #expect(!oats.unread)
    }

    @Test("Texte: Wunschpreis, günstiger als, ab … je Bezugsmenge, Eingabe mit Komma")
    func texts() {
        #expect(PriceAlertText.euro(Decimal(string: "1.5")!).hasPrefix("1,50"))
        #expect(PriceAlertText.condition(maxPrice: Decimal(string: "1.49"), baselinePrice: 2)?.hasPrefix("höchstens 1,49") == true)
        #expect(PriceAlertText.condition(maxPrice: nil, baselinePrice: Decimal(string: "1.59"))?.hasPrefix("günstiger als 1,59") == true)
        #expect(PriceAlertText.condition(maxPrice: nil, baselinePrice: nil) == nil)
        let basic = PriceAlertText.fromPrice(Decimal(string: "1.59")!, reference: "250 g")
        #expect(basic.hasPrefix("ab 1,59"))
        #expect(basic.hasSuffix("€ je 250 g"))
        #expect(PriceAlertText.fromPrice(Decimal(string: "2.29")!).hasPrefix("ab 2,29"))
        #expect(PriceAlertText.defaultOption(todayBest: nil) == "Melden, wenn es günstiger wird als heute")
        let option = PriceAlertText.defaultOption(todayBest: Decimal(string: "1.59")!)
        #expect(option.hasPrefix("Melden, wenn es günstiger wird als heute (ab 1,59"))
        #expect(option.hasSuffix(")"))
        #expect(PriceAlertText.inputText(Decimal(string: "1.5")!) == "1,50")
        #expect(PriceAlertText.inputText(Decimal(string: "12.09")!) == "12,09")
        #expect(PriceAlertText.parseMaxPrice("1,49") == Decimal(string: "1.49"))
        #expect(PriceAlertText.parseMaxPrice("1.49") == Decimal(string: "1.49"))
        #expect(PriceAlertText.parseMaxPrice("1,499") == nil)
        #expect(PriceAlertText.parseMaxPrice("0") == nil)
        #expect(PriceAlertText.parseMaxPrice("abc") == nil)
        #expect(PriceAlertText.cents(Decimal(1.5900000000000001)) == Decimal(string: "1.59"))
    }

    @Test("Treffer-Satz für Screenreader mit Markt und Datum")
    func matchSummary() throws {
        let alerts = try PriceAlert.decodeList(Data(alertRowsBody.utf8))
        let summary = PriceAlertText.matchSummary(alerts[0]) ?? ""
        #expect(summary.hasPrefix("Treffer: 1,59"))
        #expect(summary.hasSuffix("bei Lidl, Stand 08.12.2026"))
        #expect(PriceAlertText.matchSummary(alerts[1]) == nil)
    }

    @Test("Neuer Alarm: Artikel-ID klein, Name mit Größe, ohne Wunschpreis keine Spalte")
    func draft() throws {
        let upper = "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8"
        let draft = try #require(PriceAlertDraft(itemID: upper, itemName: PriceAlertDraft.itemName(name: "Haferdrink", packageSize: "1 l")))
        #expect(draft.itemID == upper.lowercased())
        #expect(draft.itemName == "Haferdrink 1 l")
        let json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(draft)) as? [String: Any])
        #expect(Set(json.keys) == ["item_id", "item_name"])

        let basic = try #require(PriceAlertDraft(itemID: "butter_250", itemName: "Butter 250 g", maxPrice: Decimal(string: "1.49")))
        #expect(basic.itemID == "butter_250")
        let basicJSON = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(basic)) as? [String: Any])
        #expect((basicJSON["max_price"] as? NSNumber)?.doubleValue == 1.49)

        #expect(PriceAlertDraft(itemID: "", itemName: "Butter") == nil)
        #expect(PriceAlertDraft(itemID: "butter_250", itemName: "  ") == nil)
        #expect(PriceAlertDraft(itemID: "butter_250", itemName: "Butter", maxPrice: 0) == nil)
        #expect(PriceAlertDraft(itemID: String(repeating: "x", count: 81), itemName: "Butter") == nil)
        #expect(PriceAlertDraft.itemName(name: "Milch 1 l", packageSize: "1 l") == "Milch 1 l")
        #expect(PriceAlertDraft.itemName(name: String(repeating: "a", count: 130), packageSize: "").count == 120)
    }

    @Test("Fehler aus docs/PREISALARME.md werden zu den App-Texten")
    func failures() {
        let cases: [(String, String?, Int, PriceAlertFailure)] = [
            ("plus_required", "P0001", 400, .plusRequired),
            ("no_price", "P0001", 400, .noPrice),
            (#"duplicate key value violates unique constraint "price_alerts_user_id_item_id_key""#, "23505", 409, .duplicate),
            ("not authenticated", "P0001", 400, .loginRequired),
            ("JWT expired", "PGRST301", 401, .loginRequired),
            ("permission denied for table price_alerts", "42501", 403, .loginRequired),
            ("boom", nil, 500, .server),
        ]
        for (message, code, status, expected) in cases {
            #expect(PriceAlertFailure.failure(message: message, code: code, status: status) == expected)
        }
        #expect(PriceAlertFailure.plusRequired.userMessage == "Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.")
        #expect(PriceAlertFailure.plusRequired.showsPlusLink)
        #expect(!PriceAlertFailure.noPrice.showsPlusLink)
        #expect(PriceAlertFailure.noPrice.userMessage == "Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an.")
        #expect(PriceAlertFailure.duplicate.userMessage == "Für diesen Artikel hast du schon einen Alarm.")
        #expect(PriceAlertFailure.loginRequired.userMessage == "Bitte melde dich an, um Preisalarme zu nutzen.")
    }

    @Test("Laden: RPC mit Nutzer-Token")
    func loadRequest() async throws {
        let http = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/my_price_alerts")
            #expect(request.httpMethod == "POST")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-token")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            #expect(request.value(forHTTPHeaderField: "Prefer") == nil)
            return (Data(alertRowsBody.utf8), try alertResponse(200))
        })
        let alerts = try await http.loadAlerts()
        #expect(alerts.count == 2)
    }

    @Test("Anlegen, Wunschpreis ändern, gelesen markieren und löschen nach Vertrag")
    func writeRequests() async throws {
        let created = try #require(PriceAlertDraft(itemID: "butter_250", itemName: "Butter 250 g"))
        let insert = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/price_alerts")
            #expect(request.httpMethod == "POST")
            #expect(request.value(forHTTPHeaderField: "Prefer") == "return=minimal")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect(body["item_id"] as? String == "butter_250")
            #expect(body["max_price"] == nil)
            return (Data(), try alertResponse(201))
        })
        try await insert.createAlert(created)

        let alertID = try #require(UUID(uuidString: "11111111-1111-4111-8111-111111111111"))
        let update = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            #expect(request.url?.absoluteString
                    == "https://example.supabase.co/rest/v1/price_alerts?id=eq.11111111-1111-4111-8111-111111111111")
            #expect(request.httpMethod == "PATCH")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect(body["max_price"] is NSNull)
            return (Data(), try alertResponse(204))
        })
        try await update.updateMaxPrice(alertID: alertID, maxPrice: nil)
        await #expect(throws: PriceAlertFailure.invalidMaxPrice) {
            try await update.updateMaxPrice(alertID: alertID, maxPrice: 0)
        }

        let alerts = try PriceAlert.decodeList(Data(alertRowsBody.utf8))
        let deviceNow = try #require(ISO8601DateFormatter().date(from: "2026-12-09T05:00:00Z"))
        let seen = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            let url = request.url?.absoluteString ?? ""
            #expect(url.hasPrefix("https://example.supabase.co/rest/v1/price_alerts?id=in.("))
            #expect(url.contains("11111111-1111-4111-8111-111111111111"))
            #expect(request.httpMethod == "PATCH")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: String])
            // Gerät geht nach: seen_at liegt trotzdem nach dem Treffer (07:45:12,123456 UTC).
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let sent = formatter.date(from: body["seen_at"] ?? "")
            let matched = ISO8601DateFormatter().date(from: "2026-12-09T07:45:12Z")
            #expect(sent != nil && matched != nil)
            if let sent, let matched {
                #expect(sent > matched.addingTimeInterval(0.2))
                #expect(sent < matched.addingTimeInterval(2))
            }
            return (Data(), try alertResponse(204))
        }, now: { deviceNow })
        try await seen.markSeen([alerts[0]])

        let delete = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            #expect(request.httpMethod == "DELETE")
            #expect(request.url?.query == "id=eq.11111111-1111-4111-8111-111111111111")
            #expect(request.httpBody == nil)
            return (Data(), try alertResponse(204))
        })
        try await delete.deleteAlert(id: alertID)
    }

    @Test("Serverfehler, fehlende Anmeldung und kein Netz")
    func errors() async throws {
        let draft = try #require(PriceAlertDraft(itemID: "butter_250", itemName: "Butter 250 g"))
        let plus = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { _ in
            (Data(#"{"code":"P0001","message":"plus_required","details":null,"hint":null}"#.utf8), try alertResponse(400))
        })
        await #expect(throws: PriceAlertFailure.plusRequired) { try await plus.createAlert(draft) }

        let anonymous = PriceReportSession(accessToken: "user-token", email: nil, isAnonymous: true)
        let signedOut = PriceAlertHTTP(config: try alertConfig(), session: { anonymous }, transport: { _ in
            Issue.record("Transport darf ohne Anmeldung nicht laufen")
            throw URLError(.badServerResponse)
        })
        await #expect(throws: PriceAlertFailure.loginRequired) { _ = try await signedOut.loadAlerts() }
        let noSession = PriceAlertHTTP(config: try alertConfig(), session: { nil }, transport: { _ in
            Issue.record("Transport darf ohne Sitzung nicht laufen")
            throw URLError(.badServerResponse)
        })
        await #expect(throws: PriceAlertFailure.loginRequired) { try await noSession.createAlert(draft) }

        let offline = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { _ in
            throw URLError(.notConnectedToInternet)
        })
        await #expect(throws: PriceAlertFailure.network) { _ = try await offline.loadAlerts() }

        let garbage = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { _ in
            (Data("<html>".utf8), try alertResponse(200))
        })
        await #expect(throws: PriceAlertFailure.server) { _ = try await garbage.loadAlerts() }
    }

    @Test("Push-Gerät: APNs-Token als Hex an register_push_token")
    func pushToken() async throws {
        let token = PriceAlertHTTP.hexToken(Data([0x00, 0xAB, 0x10, 0xFF, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06]))
        #expect(token == "00ab10ff010203040506")
        let http = PriceAlertHTTP(config: try alertConfig(), session: { validAlertSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/register_push_token")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: String])
            #expect(body == ["p_token": "00ab10ff010203040506", "p_platform": "apns"])
            return (Data(), try alertResponse(204))
        })
        try await http.registerPushToken(token, platform: "apns")
        await #expect(throws: PriceAlertFailure.server) { try await http.registerPushToken("short", platform: "apns") }
        await #expect(throws: PriceAlertFailure.server) { try await http.registerPushToken(token, platform: "sms") }
    }
}

private let validAlertSession = PriceReportSession(accessToken: "user-token", email: "user@example.org",
                                                   isAnonymous: false, userID: UUID())

private let alertRowsBody = #"""
[
  {"id": "11111111-1111-4111-8111-111111111111", "item_id": "butter_250", "item_name": "Butter 250 g",
   "max_price": null, "baseline_price": 1.79, "created_at": "2026-12-01T10:00:00.123456+00:00",
   "best_price": 1.59, "best_retailer": "Lidl", "best_observed_at": "2026-12-08T09:30:00+00:00",
   "match_price": 1.59, "match_retailer": "Lidl", "match_observed_at": "2026-12-08T09:30:00+00:00",
   "matched_at": "2026-12-09T07:45:12.123456+00:00", "unread": true, "paused": false},
  {"id": "22222222-2222-4222-8222-222222222222", "item_id": "6f1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8",
   "item_name": "Haferflocken 500 g", "max_price": "0.99", "baseline_price": null,
   "created_at": "2026-12-02T10:00:00+00:00", "best_price": null, "best_retailer": null, "best_observed_at": null,
   "match_price": null, "match_retailer": null, "match_observed_at": null, "matched_at": null,
   "unread": false, "paused": true}
]
"""#

private func alertConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func alertResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/price_alerts")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}
