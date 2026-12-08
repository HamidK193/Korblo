import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Korrektur melden: Eingaben und HTTP-Vertrag ohne Netzwerk")
struct ProductFeedbackDataTests {
    @Test("Arten entsprechen dem Vertrag; nur Angebotsarten brauchen einen Angebotspreis")
    func kinds() {
        #expect(ProductFeedbackKind.allCases.map(\.rawValue) == [
            "price", "offer_ended", "offer_end_date", "name", "package", "image", "category", "other"
        ])
        #expect(ProductFeedbackKind.allCases.filter(\.needsOffer) == [.offerEnded, .offerEndDate])
        #expect(ProductFeedbackKind.allCases.allSatisfy { !$0.title.isEmpty })
        #expect(observation(offerType: "sale").isOfferPrice)
        #expect(observation(offerType: "app_discount").isOfferPrice)
        #expect(!observation(offerType: "regular").isOfferPrice)
        #expect(!observation(offerType: nil).isOfferPrice)
    }

    @Test("Preis über 0 und unter 1000 Euro mit deutscher Dezimaleingabe")
    func price() {
        #expect(ProductFeedbackValidation.price("1,79") == Decimal(string: "1.79"))
        #expect(ProductFeedbackValidation.price(" 999,99 ") == Decimal(string: "999.99"))
        #expect(ProductFeedbackValidation.price("0,01") == Decimal(string: "0.01"))
        for value in ["0", "0,00", "1000", "1.000,00", "-1", "1e2", "1,999", "", "abc", ".5"] {
            #expect(ProductFeedbackValidation.price(value) == nil)
        }
    }

    @Test("Datum höchstens 30 Tage zurück und 120 Tage voraus, Kalender in Deutschland")
    func dateRange() throws {
        let now = try #require(ISO8601DateFormatter().date(from: "2026-12-08T10:00:00Z"))
        for value in ["2026-11-08", "2026-12-08", "2027-04-07"] {
            #expect(ProductFeedbackValidation.isAllowedDate(value, now: now))
        }
        for value in ["2026-11-07", "2027-04-08", "2026-02-30", "08.12.2026", "2026-12-08T00:00:00Z"] {
            #expect(!ProductFeedbackValidation.isAllowedDate(value, now: now))
        }
        let range = ProductFeedbackValidation.dateRange(now: now)
        #expect(PriceReportValidation.dateString(range.lowerBound) == "2026-11-08")
        #expect(PriceReportValidation.dateString(range.upperBound) == "2027-04-07")
    }

    @Test("Payload kodiert p_-Felder, kürzt Leerraum und lässt leere Felder weg")
    func payloadEncoding() throws {
        let input = try draft(kind: .price, message: "  Am Regal steht 1,79  ", price: Decimal(string: "1.79"))
            .payload(photoPath: nil, now: now())
        let object = try #require(JSONSerialization.jsonObject(with: JSONEncoder().encode(input)) as? [String: Any])
        #expect(object["p_kind"] as? String == "price")
        #expect(object["p_product_ref"] as? String == "article-1")
        #expect(object["p_product_name"] as? String == "Butter 250 g")
        #expect(object["p_message"] as? String == "Am Regal steht 1,79")
        #expect((object["p_suggested_price"] as? NSNumber)?.decimalValue == Decimal(string: "1.79"))
        #expect(Set(object.keys) == ["p_kind", "p_product_ref", "p_product_name", "p_message", "p_suggested_price"])
    }

    @Test("Ohne Nachricht, Vorschlag, Preis oder Foto keine Meldung, außer bei Angeboten")
    func contentRule() throws {
        #expect(throws: ProductFeedbackFailure.missingContent) {
            try draft(kind: .other, message: "   ").payload(photoPath: nil, now: now())
        }
        #expect(throws: ProductFeedbackFailure.missingContent) { try draft(kind: .image).validate(hasPhoto: false, now: now()) }
        try draft(kind: .image).validate(hasPhoto: true, now: now())
        try draft(kind: .name, text: "Weihenstephan Butter").validate(hasPhoto: false, now: now())

        #expect(throws: ProductFeedbackFailure.invalidField("observation_id")) {
            try draft(kind: .offerEnded).validate(hasPhoto: false, now: now())
        }
        try draft(kind: .offerEnded, observation: offerID).validate(hasPhoto: false, now: now())
        #expect(throws: ProductFeedbackFailure.invalidField("suggested_date")) {
            try draft(kind: .offerEndDate, observation: offerID).validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("suggested_date")) {
            try draft(kind: .offerEndDate, observation: offerID, date: "2027-05-01").validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("suggested_date")) {
            try draft(kind: .other, message: "Hinweis", date: "2026-12-12").validate(hasPhoto: false, now: now())
        }
        let offer = try draft(kind: .offerEndDate, observation: offerID, date: "2026-12-12").payload(photoPath: nil, now: now())
        #expect(offer.suggestedDate == "2026-12-12")
        #expect(offer.observationID == offerID)
    }

    @Test("Feldlängen und Pflichtfelder wie in der Datenbank")
    func lengths() {
        #expect(throws: ProductFeedbackFailure.invalidField("message")) {
            try draft(kind: .other, message: String(repeating: "a", count: 1001)).validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("suggested_text")) {
            try draft(kind: .package, text: String(repeating: "5", count: 201)).validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("product_name")) {
            try ProductFeedbackDraft(kind: .other, productRef: "article-1", productName: " ", message: "x")
                .validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("suggested_price")) {
            try draft(kind: .price, price: 1000).validate(hasPhoto: false, now: now())
        }
        #expect(throws: ProductFeedbackFailure.invalidField("photo_path")) {
            try draft(kind: .image).payload(photoPath: "../x.jpg", now: now())
        }
    }

    @Test("Foto höchstens 3 MB und nur JPEG, PNG oder WebP")
    func photo() throws {
        #expect(try ProductFeedbackPhoto(data: Data([1, 2, 3]), contentType: "image/jpeg").fileExtension == "jpg")
        #expect(try ProductFeedbackPhoto(data: Data([1]), contentType: "image/webp").fileExtension == "webp")
        #expect(throws: ProductFeedbackFailure.photoTooLarge) {
            try ProductFeedbackPhoto(data: Data(count: 3_000_001), contentType: "image/jpeg")
        }
        #expect(throws: ProductFeedbackFailure.invalidField("photo")) {
            try ProductFeedbackPhoto(data: Data([1]), contentType: "image/gif")
        }
        let path = ProductFeedbackValidation.photoPath(userID: userID, fileID: fileID, fileExtension: "jpg")
        #expect(path == "\(userID.uuidString.lowercased())/\(fileID.uuidString.lowercased()).jpg")
        #expect(ProductFeedbackValidation.isValidPhotoPath(path))
        #expect(!ProductFeedbackValidation.isValidPhotoPath(path.uppercased()))
    }

    @Test("Ohne echte Session wird der Transport nie aufgerufen")
    func sessionGate() async throws {
        let sessions: [PriceReportSession?] = [
            nil,
            .init(accessToken: "anon-example", email: "user@example.org", isAnonymous: false, userID: userID),
            .init(accessToken: "user-token", email: "user@example.org", isAnonymous: true, userID: userID),
            .init(accessToken: "user-token", email: nil, isAnonymous: false, userID: userID),
            .init(accessToken: " ", email: "user@example.org", isAnonymous: false, userID: userID)
        ]
        for session in sessions {
            let http = ProductFeedbackHTTP(config: try feedbackConfig(), session: { session }, transport: { _ in
                Issue.record("Transport darf ohne Session nicht laufen")
                throw URLError(.badServerResponse)
            })
            do {
                _ = try await http.send(draft(kind: .other, message: "Hinweis"), photo: nil, now: now())
                Issue.record("Session hätte abgelehnt werden müssen")
            } catch {
                #expect(error as? ProductFeedbackFailure == .loginRequired)
            }
        }
    }

    @Test("Foto geht in den privaten Ordner des Nutzers, danach RPC mit Foto-Pfad")
    func requestContract() async throws {
        let photo = try ProductFeedbackPhoto(data: Data([0xFF, 0xD8, 0xFF]), contentType: "image/jpeg")
        let path = ProductFeedbackValidation.photoPath(userID: userID, fileID: fileID, fileExtension: "jpg")
        let http = ProductFeedbackHTTP(config: try feedbackConfig(), session: { validFeedbackSession }, transport: { request in
            #expect(request.httpMethod == "POST")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-token")
            #expect(request.value(forHTTPHeaderField: "apikey") == "anon-example")
            let url = request.url?.absoluteString
            if url == "https://example.supabase.co/storage/v1/object/feedback-photos/\(path)" {
                #expect(request.value(forHTTPHeaderField: "Content-Type") == "image/jpeg")
                #expect(request.value(forHTTPHeaderField: "x-upsert") == "false")
                #expect(request.httpBody == photo.data)
                return (Data(#"{"Key":"feedback-photos/x"}"#.utf8), try feedbackResponse(200))
            }
            #expect(url == "https://example.supabase.co/rest/v1/rpc/send_product_feedback")
            #expect(request.value(forHTTPHeaderField: "Content-Type") == "application/json")
            let bodyData = try #require(request.httpBody)
            let body = try #require(JSONSerialization.jsonObject(with: bodyData) as? [String: Any])
            #expect(body["p_kind"] as? String == "image")
            #expect(body["p_photo_path"] as? String == path)
            return (Data(feedbackSuccessBody.utf8), try feedbackResponse(200))
        }, makeFileID: { fileID })
        let receipt = try await http.send(draft(kind: .image), photo: photo, now: now())
        #expect(receipt.status == "open")
    }

    @Test("Fehlgeschlagener Foto-Upload sendet keine Meldung")
    func uploadFailure() async throws {
        let photo = try ProductFeedbackPhoto(data: Data([1]), contentType: "image/png")
        let http = ProductFeedbackHTTP(config: try feedbackConfig(), session: { validFeedbackSession }, transport: { request in
            #expect(request.url?.path.contains("/storage/v1/object/feedback-photos/") == true)
            return (Data(), try feedbackResponse(400))
        })
        do {
            _ = try await http.send(draft(kind: .image), photo: photo, now: now())
            Issue.record("Upload-Fehler erwartet")
        } catch { #expect(error as? ProductFeedbackFailure == .photoUpload) }
    }

    @Test("Serverfehler werden auf verständliche Meldungen abgebildet")
    func errors() async throws {
        let cases: [(Int, String, ProductFeedbackFailure)] = [
            (400, #"{"code":"P0001","message":"invalid_field:p_message"}"#, .invalidField("message")),
            (400, #"{"code":"P0001","message":"invalid_field:suggested_date"}"#, .invalidField("suggested_date")),
            (400, #"{"message":"photo_missing"}"#, .photoUpload),
            (400, #"{"message":"duplicate"}"#, .duplicate),
            (400, #"{"message":"rate_limited"}"#, .rateLimited),
            (400, #"{"message":"login_required"}"#, .loginRequired),
            (401, #"{"message":"JWT expired"}"#, .loginRequired),
            (400, "not json", .server),
            (500, #"{"message":"boom"}"#, .server),
            (200, #"[{"id":"651320b8-c4d8-4c9e-87af-fae0013ce2ca","status":"accepted","created_at":"2026-12-08T12:00:00Z"}]"#, .server),
            (200, "[]", .server)
        ]
        for (status, body, expected) in cases {
            let http = ProductFeedbackHTTP(config: try feedbackConfig(), session: { validFeedbackSession }, transport: { _ in
                (Data(body.utf8), try feedbackResponse(status))
            })
            do {
                _ = try await http.send(draft(kind: .other, message: "Hinweis"), photo: nil, now: now())
                Issue.record("Fehler erwartet für Status \(status)")
            } catch {
                #expect(error as? ProductFeedbackFailure == expected)
                #expect(!expected.userMessage.isEmpty)
            }
        }
    }

    @Test("Verbindungsabbruch wird als Netzwerkfehler gemeldet")
    func offline() async throws {
        let http = ProductFeedbackHTTP(config: try feedbackConfig(), session: { validFeedbackSession }, transport: { _ in
            throw URLError(.notConnectedToInternet)
        })
        do {
            _ = try await http.send(draft(kind: .other, message: "Hinweis"), photo: nil, now: now())
            Issue.record("Netzwerkfehler erwartet")
        } catch { #expect(error as? ProductFeedbackFailure == .network) }
    }
}

private let userID = UUID(uuidString: "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8")!
private let fileID = UUID(uuidString: "0A1B2C3D-4E5F-4061-8273-94A5B6C7D8E9")!
private let offerID = UUID(uuidString: "1D4AAD3E-D5E6-4A67-9CEB-F698A3B98D13")!
private let validFeedbackSession = PriceReportSession(accessToken: "user-token", email: "user@example.org",
                                                      isAnonymous: false, userID: userID)
private let feedbackSuccessBody = #"[{"id":"651320b8-c4d8-4c9e-87af-fae0013ce2ca","status":"open","created_at":"2026-12-08T12:00:00Z"}]"#

private func now() -> Date {
    ISO8601DateFormatter().date(from: "2026-12-08T10:00:00Z")!
}

private func draft(kind: ProductFeedbackKind, message: String? = nil, text: String? = nil, price: Decimal? = nil,
                   observation: UUID? = nil, date: String? = nil) -> ProductFeedbackDraft {
    ProductFeedbackDraft(kind: kind, productRef: "article-1", productName: "Butter 250 g", observationID: observation,
                         message: message, suggestedText: text, suggestedPrice: price, suggestedDate: date)
}

private func observation(offerType: String?) -> PriceObservation {
    PriceObservation(id: "o1", retailer: "Lidl", storeLocation: "Deutschland", price: 1, observedAt: Date(),
                     source: "Test", sourceDetail: "Test", confidence: 1, offerType: offerType)
}

private func feedbackConfig() throws -> AppConfig {
    try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
}

private func feedbackResponse(_ status: Int) throws -> HTTPURLResponse {
    try #require(HTTPURLResponse(url: URL(string: "https://example.supabase.co/rest/v1/rpc/send_product_feedback")!,
                                statusCode: status, httpVersion: nil, headerFields: nil))
}
