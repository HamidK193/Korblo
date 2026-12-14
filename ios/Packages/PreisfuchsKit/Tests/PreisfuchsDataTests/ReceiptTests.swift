import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Kassenbon: Vorschau, Einreichen und Fehlertexte ohne Netzwerk")
struct ReceiptDataTests {
    @Test("Vorschau-Antwort aus docs/KASSENBON.md wird gelesen")
    func decodePreview() throws {
        let preview = try JSONDecoder().decode(ReceiptPreview.self, from: Data(receiptPreviewBody.utf8))
        #expect(preview.retailerID == "lidl")
        #expect(preview.purchasedOn == "2026-12-09")
        #expect(preview.items.count == 2)
        let butter = preview.items[0]
        #expect(butter.name == "Butter")
        #expect(butter.quantity == 2)
        #expect(butter.unitPrice == Decimal(string: "1.79"))
        #expect(butter.total == Decimal(string: "3.58"))
        #expect(butter.discount == Decimal(string: "0.3"))
        #expect(butter.candidates.count == 2)
        #expect(butter.candidates[0].source == "alias")
        #expect(butter.candidates[0].label == "Milbona Butter · 250 g")
        let bananas = preview.items[1]
        #expect(bananas.isWeighed)
        #expect(bananas.quantity == Decimal(string: "0.756"))
        #expect(bananas.candidates.isEmpty)
        #expect(preview.skipped.map(\.reason) == ["deposit", "total"])
        #expect(preview.skipped[0].reasonText == "Pfand")
        #expect(!preview.isUnsupportedChain)
    }

    @Test("Vorauswahl: bestätigte Zuordnung oder Ähnlichkeit ab 0,6")
    func preselect() {
        let id = UUID()
        func item(_ candidates: [ReceiptCandidate]) -> ReceiptPreviewItem {
            ReceiptPreviewItem(lineText: "x 1,00", name: "x", unitPrice: 1, candidates: candidates)
        }
        #expect(item([ReceiptCandidate(articleID: id, name: "A", score: 0.6, source: "match")]).preselected?.articleID == id)
        #expect(item([ReceiptCandidate(articleID: id, name: "A", score: 0.59, source: "match")]).preselected == nil)
        #expect(item([ReceiptCandidate(articleID: id, name: "A", score: 0.3, source: "alias")]).preselected?.articleID == id)
        #expect(item([]).preselected == nil)
    }

    @Test("Kette fehlt, aber erkannt (dm): noch nicht bei Korblo")
    func unsupportedChain() throws {
        let body = #"{"retailer_id":null,"retailer_hint":"dm","purchased_on":null,"items":[],"skipped":[]}"#
        let preview = try JSONDecoder().decode(ReceiptPreview.self, from: Data(body.utf8))
        #expect(preview.isUnsupportedChain)
        #expect(ReceiptChain.displayName(for: "aldi_sued") == "Aldi Süd")
        #expect(ReceiptChain.displayName(for: "globus") == "Globus")
        // Netto ist ein Eintrag für beide Firmen; die Firma kommt aus ReceiptNetto.
        #expect(ReceiptChain.allCases.map(\.rawValue) == [
            "lidl", "aldi_sued", "aldi_nord", "rewe", "edeka", "kaufland", "penny", "netto", "norma", "combi"
        ])
    }

    @Test("Kaufdatum: nicht in der Zukunft, höchstens 30 Tage alt (deutsche Zeit)")
    func purchaseDate() {
        // 9.12.2026, 23:30 in Berlin ist schon der 10.12.
        let lateEvening = ISO8601DateFormatter().date(from: "2026-12-09T23:30:00Z")!
        #expect(ReceiptValidation.isAllowedPurchaseDate("2026-12-10", now: lateEvening))
        #expect(ReceiptValidation.isAllowedPurchaseDate("2026-11-10", now: lateEvening))
        #expect(!ReceiptValidation.isAllowedPurchaseDate("2026-11-09", now: lateEvening))
        #expect(!ReceiptValidation.isAllowedPurchaseDate("2026-12-11", now: lateEvening))
        #expect(!ReceiptValidation.isAllowedPurchaseDate("10.12.2026", now: lateEvening))
        #expect(!ReceiptValidation.isAllowedPurchaseDate("2026-02-30", now: lateEvening))
    }

    @Test("Einreichen: Body nach Vertrag, Zahlen als JSON-Zahlen, Rabatt nur wenn plausibel")
    func submissionBody() throws {
        let preview = try JSONDecoder().decode(ReceiptPreview.self, from: Data(receiptPreviewBody.utf8))
        let article = UUID(uuidString: "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8")!
        let photoPath = ProductFeedbackValidation.photoPath(userID: receiptUserID, fileID: receiptFileID, fileExtension: "jpg")
        let submission = try ReceiptSubmission(
            retailerID: "lidl", storeID: nil, purchasedOn: "2026-12-09", photoPath: photoPath,
            items: [ReceiptSubmitItem(item: preview.items[0], articleID: article),
                    ReceiptSubmitItem(item: preview.items[1], articleID: nil)],
            now: receiptNow())
        let json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(submission)) as? [String: Any])
        #expect(json["retailer_id"] as? String == "lidl")
        #expect(json["store_id"] == nil)
        #expect(json["photo_path"] as? String == photoPath)
        let items = try #require(json["items"] as? [[String: Any]])
        #expect(items[0]["article_id"] as? String == article.uuidString.lowercased())
        #expect((items[0]["quantity"] as? NSNumber)?.intValue == 2)
        #expect((items[0]["unit_price"] as? NSNumber)?.decimalValue == Decimal(string: "1.79"))
        #expect((items[0]["discount"] as? NSNumber)?.decimalValue == Decimal(string: "0.3"))
        #expect(items[0]["name"] as? String == "Butter")
        #expect(items[1]["article_id"] == nil)
        #expect(items[1]["discount"] == nil)
        #expect(items[1]["is_weighed"] as? Bool == true)

        let tooBig = ReceiptPreviewItem(lineText: "Cola 1,00", name: "Cola", unitPrice: 1, discount: 1)
        #expect(ReceiptSubmitItem(item: tooBig, articleID: nil).discount == nil)

        #expect(throws: ReceiptFailure.invalidField("purchased_on")) {
            try ReceiptSubmission(retailerID: "lidl", storeID: nil, purchasedOn: "2026-10-01", photoPath: photoPath,
                                  items: submission.items, now: receiptNow())
        }
        #expect(throws: ReceiptFailure.invalidField("items")) {
            try ReceiptSubmission(retailerID: "lidl", storeID: nil, purchasedOn: "2026-12-09", photoPath: photoPath,
                                  items: [], now: receiptNow())
        }
        #expect(throws: ReceiptFailure.photoRequired) {
            try ReceiptSubmission(retailerID: "lidl", storeID: nil, purchasedOn: "2026-12-09", photoPath: "",
                                  items: submission.items, now: receiptNow())
        }
    }

    @Test("Fehlercodes werden zu deutschen Texten")
    func errorTexts() {
        #expect(ReceiptFailure.failure(forMessage: "login_required") == .loginRequired)
        #expect(ReceiptFailure.failure(forMessage: "rate_limited") == .rateLimited)
        #expect(ReceiptFailure.failure(forMessage: "duplicate") == .duplicate)
        #expect(ReceiptFailure.failure(forMessage: "photo_required") == .photoRequired)
        #expect(ReceiptFailure.failure(forMessage: "photo_missing") == .photoMissing)
        #expect(ReceiptFailure.failure(forMessage: "boom") == .server)
        #expect(ReceiptFailure.failure(forMessage: "invalid_field:items.3.unit_price") == .invalidField("items.3.unit_price"))
        #expect(ReceiptFailure.invalidField("items.3.unit_price").userMessage == "Bitte prüfe Position 3 (Preis).")
        #expect(ReceiptFailure.invalidField("items.2").userMessage == "Bitte prüfe Position 2.")
        #expect(ReceiptFailure.invalidField("items.1.article_id").userMessage == "Bitte prüfe Position 1 (Artikel).")
        #expect(ReceiptFailure.invalidField("purchased_on").userMessage
                == "Das Kaufdatum muss in den letzten 30 Tagen liegen und darf nicht in der Zukunft sein.")
        #expect(ReceiptFailure.invalidField("store_id").userMessage == "Bitte wähle den Markt aus.")
        #expect(ReceiptFailure.invalidField("lines").userMessage == ReceiptFailure.noText.userMessage)
        #expect(ReceiptFailure.rateLimited.userMessage == "Du hast heute schon viele Bons geschickt. Bitte versuche es morgen erneut.")
    }

    @Test("Vorschau-Anfrage: Zeilen und Kette als RPC-Parameter mit Nutzer-Token")
    func previewRequest() async throws {
        let http = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/receipt_preview")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-token")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect(body["p_lines"] as? [String] == ["LIDL", "Butter 1,79 A"])
            #expect(body["p_retailer_id"] is NSNull)
            return (Data(receiptPreviewBody.utf8), try receiptResponse(200))
        })
        let preview = try await http.preview(lines: ["LIDL", "Butter 1,79 A"], retailerID: nil)
        #expect(preview.items.count == 2)
    }

    @Test("Ohne Text wird nichts gesendet; ohne Anmeldung auch nicht")
    func previewGuards() async throws {
        let http = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { _ in
            Issue.record("Transport darf nicht laufen")
            throw URLError(.badServerResponse)
        })
        await #expect(throws: ReceiptFailure.noText) { _ = try await http.preview(lines: ["", " "], retailerID: nil) }
        let anonymous = PriceReportSession(accessToken: "user-token", email: nil, isAnonymous: true, userID: receiptUserID)
        let signedOut = ReceiptHTTP(config: try receiptConfig(), session: { anonymous }, transport: { _ in
            Issue.record("Transport darf nicht laufen")
            throw URLError(.badServerResponse)
        })
        await #expect(throws: ReceiptFailure.loginRequired) { _ = try await signedOut.preview(lines: ["A 1,00"], retailerID: nil) }
    }

    @Test("Foto geht in den privaten Ordner des Nutzers in receipt-photos")
    func upload() async throws {
        let expected = ProductFeedbackValidation.photoPath(userID: receiptUserID, fileID: receiptFileID, fileExtension: "jpg")
        let http = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/storage/v1/object/receipt-photos/\(expected)")
            #expect(request.value(forHTTPHeaderField: "Content-Type") == "image/jpeg")
            #expect(request.value(forHTTPHeaderField: "x-upsert") == "false")
            return (Data(), try receiptResponse(200))
        }, makeFileID: { receiptFileID })
        #expect(try await http.uploadPhoto(Data([0xFF, 0xD8, 0xFF])) == expected)
        await #expect(throws: ReceiptFailure.photoTooLarge) {
            _ = try await http.uploadPhoto(Data(count: ReceiptValidation.maxPhotoBytes + 1))
        }
    }

    @Test("Einreichen gibt die Bon-ID zurück; Serverfehler werden abgebildet")
    func submit() async throws {
        let photoPath = ProductFeedbackValidation.photoPath(userID: receiptUserID, fileID: receiptFileID, fileExtension: "jpg")
        let item = ReceiptSubmitItem(item: ReceiptPreviewItem(lineText: "Cola 1,39 B", name: "Cola", unitPrice: Decimal(string: "1.39")!),
                                     articleID: UUID())
        let submission = try ReceiptSubmission(retailerID: "lidl", storeID: nil, purchasedOn: "2026-12-09",
                                               photoPath: photoPath, items: [item], now: receiptNow())
        let ok = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { request in
            #expect(request.url?.absoluteString == "https://example.supabase.co/rest/v1/rpc/submit_receipt")
            let httpBody = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: httpBody) as? [String: Any])
            #expect((body["p_receipt"] as? [String: Any])?["purchased_on"] as? String == "2026-12-09")
            return (Data(#""651320b8-c4d8-4c9e-87af-fae0013ce2ca""#.utf8), try receiptResponse(200))
        })
        #expect(try await ok.submit(submission) == UUID(uuidString: "651320b8-c4d8-4c9e-87af-fae0013ce2ca"))

        let cases: [(Int, String, ReceiptFailure)] = [
            (400, #"{"code":"P0001","message":"rate_limited"}"#, .rateLimited),
            (400, #"{"message":"duplicate"}"#, .duplicate),
            (400, #"{"message":"photo_missing"}"#, .photoMissing),
            (400, #"{"message":"invalid_field:items.2.quantity"}"#, .invalidField("items.2.quantity")),
            (401, #"{"message":"JWT expired"}"#, .loginRequired),
            (500, "nope", .server),
        ]
        for (status, body, expected) in cases {
            let http = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { _ in
                (Data(body.utf8), try receiptResponse(status))
            })
            await #expect(throws: expected) { _ = try await http.submit(submission) }
        }
        let offline = ReceiptHTTP(config: try receiptConfig(), session: { validReceiptSession }, transport: { _ in
            throw URLError(.notConnectedToInternet)
        })
        await #expect(throws: ReceiptFailure.network) { _ = try await offline.submit(submission) }
    }

    @Test("Netto: ein Eintrag in der Marktwahl, gesendet wird immer die Firma")
    func nettoCompany() throws {
        #expect(ReceiptChain.netto.title == "Netto")
        #expect(ReceiptChain.displayName(for: "netto_dansk") == "Netto mit Hund (Stavenhagen)")
        #expect(ReceiptChain.displayName(for: "netto_md") == "Netto Marken-Discount")
        let preview = try JSONDecoder().decode(ReceiptPreview.self, from: Data(receiptPreviewBody.utf8))
        let rows = ReceiptReview.rows(for: preview)
        // „Netto“ allein: Senden gesperrt, bis die Frage beantwortet ist.
        let open = ReceiptNetto.retailerID(choice: ReceiptNetto.chainID, member: nil)
        #expect(ReceiptReview.problem(retailerID: open, purchasedOn: "2026-12-09", rows: rows, now: receiptNow())
                == ReceiptNetto.memberProblem)
        let answered = ReceiptNetto.retailerID(choice: ReceiptNetto.chainID, member: "netto_dansk")
        #expect(ReceiptReview.problem(retailerID: answered, purchasedOn: "2026-12-09", rows: rows, now: receiptNow()) == nil)

        let retailerID = try #require(answered)
        let photoPath = ProductFeedbackValidation.photoPath(userID: receiptUserID, fileID: receiptFileID, fileExtension: "jpg")
        let submission = try ReceiptSubmission(retailerID: retailerID, storeID: nil, purchasedOn: "2026-12-09",
                                               photoPath: photoPath, items: ReceiptReview.submitItems(rows), now: receiptNow())
        let json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(submission)) as? [String: Any])
        #expect(json["retailer_id"] as? String == "netto_dansk")
        #expect(throws: ReceiptFailure.invalidField("retailer_id")) {
            try ReceiptSubmission(retailerID: ReceiptNetto.chainID, storeID: nil, purchasedOn: "2026-12-09",
                                  photoPath: photoPath, items: submission.items, now: receiptNow())
        }
    }

    @Test("Filiale mit Händler: bei Netto bestimmt sie die Firma")
    func storeWithRetailer() throws {
        let body = #"""
        [{"id": "8c1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8", "name": "Netto", "street": "Am Markt 2", "postcode": "17153",
          "city": "Stavenhagen", "is_active": true, "retailer_id": "netto_dansk"}]
        """#
        let stores = try JSONDecoder().decode([ReceiptStore].self, from: Data(body.utf8))
        let store = try #require(stores.first)
        #expect(store.retailerID == "netto_dansk")
        #expect(store.label == "Netto, Am Markt 2, 17153 Stavenhagen")
        #expect(ReceiptNetto.retailerID(choice: ReceiptNetto.chainID, member: "netto_md", storeRetailerID: store.retailerID)
                == "netto_dansk")

        let photoPath = ProductFeedbackValidation.photoPath(userID: receiptUserID, fileID: receiptFileID, fileExtension: "jpg")
        let item = ReceiptSubmitItem(item: ReceiptPreviewItem(lineText: "Quark 0,99 A", name: "Quark", unitPrice: Decimal(string: "0.99")!),
                                     articleID: UUID())
        let submission = try ReceiptSubmission(retailerID: store.retailerID, storeID: store.id, purchasedOn: "2026-12-09",
                                               photoPath: photoPath, items: [item], now: receiptNow())
        let json = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(submission)) as? [String: Any])
        #expect(json["retailer_id"] as? String == "netto_dansk")
        #expect(json["store_id"] as? String == "8c1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8")
    }
}

private let receiptUserID = UUID(uuidString: "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8")!
private let receiptFileID = UUID(uuidString: "0A1B2C3D-4E5F-4061-8273-94A5B6C7D8E9")!
private let validReceiptSession = PriceReportSession(accessToken: "user-token", email: "user@example.org",
                                                     isAnonymous: false, userID: receiptUserID)

private let receiptPreviewBody = #"""
{
  "retailer_id": "lidl",
  "retailer_hint": "lidl",
  "purchased_on": "2026-12-09",
  "items": [
    {"position": 1, "line_text": "Butter 2 x 1,79 3,58 A", "name": "Butter", "quantity": 2, "unit_price": 1.79,
     "total": 3.58, "discount": 0.30, "discount_text": "Lidl Plus Rabatt", "is_weighed": false,
     "candidates": [
       {"article_id": "11111111-2222-4333-8444-555555555555", "name": "Butter", "brand_name": "Milbona",
        "package_size": "250 g", "score": 1.0, "source": "alias"},
       {"article_id": "21111111-2222-4333-8444-555555555555", "name": "Süßrahmbutter", "brand_name": "Milbona",
        "package_size": "250 g", "score": 0.71, "source": "match"}
     ]},
    {"position": 2, "line_text": "Bananen 1,13 A", "name": "Bananen", "quantity": 0.756, "unit_price": 1.49,
     "total": 1.13, "discount": 0, "discount_text": null, "is_weighed": true, "candidates": []}
  ],
  "skipped": [
    {"line_text": "Pfandartikel 0,25 EUR 0,25 B *", "reason": "deposit"},
    {"line_text": "zu zahlen 6,28", "reason": "total"}
  ]
}
"""#

private func receiptNow() -> Date {
    ISO8601DateFormatter().date(from: "2026-12-09T10:00:00Z")!
}

private func receiptConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func receiptResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/rpc/submit_receipt")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}

@Suite("Kassenbon: Prüfansicht")
struct ReceiptReviewTests {
    @Test("Vorauswahl, Weglassen und Sendebereitschaft")
    func review() throws {
        let preview = try JSONDecoder().decode(ReceiptPreview.self, from: Data(receiptPreviewBody.utf8))
        var rows = ReceiptReview.rows(for: preview)
        #expect(rows.map(\.id) == [0, 1])
        #expect(rows[0].articleID == UUID(uuidString: "11111111-2222-4333-8444-555555555555"))
        #expect(rows[0].articleLabel == "Milbona Butter · 250 g")
        #expect(rows[1].articleID == nil)
        #expect(ReceiptReview.problem(retailerID: "lidl", purchasedOn: "2026-12-09", rows: rows, now: receiptNow()) == nil)
        #expect(ReceiptReview.problem(retailerID: nil, purchasedOn: "2026-12-09", rows: rows, now: receiptNow())
                == "Bitte wähle den Markt aus.")
        #expect(ReceiptReview.problem(retailerID: "lidl", purchasedOn: "2026-12-10", rows: rows, now: receiptNow()) != nil)
        // Positionen ohne Artikel gehen als Beleg mit.
        #expect(ReceiptReview.submitItems(rows).count == 2)
        rows[0].isIncluded = false
        #expect(ReceiptReview.submitItems(rows).map(\.name) == ["Bananen"])
        #expect(ReceiptReview.problem(retailerID: "lidl", purchasedOn: "2026-12-09", rows: rows, now: receiptNow())
                == "Ordne mindestens einer Position einen Artikel zu.")
        rows[1].isIncluded = false
        #expect(ReceiptReview.problem(retailerID: "lidl", purchasedOn: "2026-12-09", rows: rows, now: receiptNow())
                == ReceiptFailure.invalidField("items").userMessage)
    }
}
