import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Kassenbon-RPCs mit dem Token des angemeldeten Nutzers (docs/KASSENBON.md).
public struct ReceiptHTTP: Sendable {
    public static let photoBucket = "receipt-photos"
    private let config: AppConfig
    private let session: @Sendable () async throws -> PriceReportSession?
    private let transport: PriceReportHTTP.Transport
    private let makeFileID: @Sendable () -> UUID

    public init(config: AppConfig,
                session: @escaping @Sendable () async throws -> PriceReportSession?,
                transport: @escaping PriceReportHTTP.Transport,
                makeFileID: @escaping @Sendable () -> UUID = { UUID() }) {
        self.config = config
        self.session = session
        self.transport = transport
        self.makeFileID = makeFileID
    }

    public func preview(lines: [String], retailerID: String?) async throws -> ReceiptPreview {
        let current = try await signedInSession()
        let clipped = Array(lines.map(ReceiptValidation.clipped).prefix(200))
        guard clipped.contains(where: { !$0.isEmpty }) else { throw ReceiptFailure.noText }
        var request = makeRequest("rest/v1/rpc/receipt_preview", token: current.accessToken, contentType: "application/json")
        request.httpBody = try JSONEncoder().encode(PreviewBody(lines: clipped, retailerID: retailerID))
        let data = try await perform(request)
        guard let preview = try? JSONDecoder().decode(ReceiptPreview.self, from: data) else { throw ReceiptFailure.server }
        return preview
    }

    /// Lädt ein bereits verkleinertes JPEG hoch; Pfad `<uid>/<uuid>.jpg`.
    public func uploadPhoto(_ jpeg: Data) async throws -> String {
        guard !jpeg.isEmpty else { throw ReceiptFailure.photoRequired }
        guard jpeg.count <= ReceiptValidation.maxPhotoBytes else { throw ReceiptFailure.photoTooLarge }
        let current = try await signedInSession()
        guard let userID = current.userID else { throw ReceiptFailure.loginRequired }
        let path = ProductFeedbackValidation.photoPath(userID: userID, fileID: makeFileID(), fileExtension: "jpg")
        var request = makeRequest("storage/v1/object/\(Self.photoBucket)/\(path)", token: current.accessToken,
                                  contentType: "image/jpeg")
        request.timeoutInterval = 60
        request.setValue("false", forHTTPHeaderField: "x-upsert")
        request.httpBody = jpeg
        let response: HTTPURLResponse
        do { response = try await transport(request).1 }
        catch is CancellationError { throw CancellationError() }
        catch { throw ReceiptFailure.network }
        switch response.statusCode {
        case 200, 201: return path
        case 401, 403: throw ReceiptFailure.loginRequired
        case 413: throw ReceiptFailure.photoTooLarge
        default: throw ReceiptFailure.photoMissing
        }
    }

    public func submit(_ submission: ReceiptSubmission) async throws -> UUID {
        let current = try await signedInSession()
        var request = makeRequest("rest/v1/rpc/submit_receipt", token: current.accessToken, contentType: "application/json")
        request.httpBody = try JSONEncoder().encode(SubmitBody(receipt: submission))
        let data = try await perform(request)
        guard let text = try? JSONDecoder().decode(String.self, from: data), let id = UUID(uuidString: text) else {
            throw ReceiptFailure.server
        }
        return id
    }

    private func signedInSession() async throws -> PriceReportSession {
        let current: PriceReportSession?
        do { current = try await session() }
        catch is CancellationError { throw CancellationError() }
        catch is URLError { throw ReceiptFailure.network }
        catch { throw ReceiptFailure.loginRequired }
        guard let current, !current.isAnonymous,
              !current.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              current.accessToken != config.anonKey else { throw ReceiptFailure.loginRequired }
        return current
    }

    private func makeRequest(_ path: String, token: String, contentType: String) -> URLRequest {
        var request = URLRequest(url: config.supabaseURL.appendingPathComponent(path))
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue(contentType, forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return request
    }

    private func perform(_ request: URLRequest) async throws -> Data {
        let data: Data
        let response: HTTPURLResponse
        do { (data, response) = try await transport(request) }
        catch is CancellationError { throw CancellationError() }
        catch { throw ReceiptFailure.network }
        if (200..<300).contains(response.statusCode) { return data }
        let message = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.message ?? ""
        let failure = ReceiptFailure.failure(forMessage: message)
        if failure == .server, response.statusCode == 401 || response.statusCode == 403 { throw ReceiptFailure.loginRequired }
        throw failure
    }

    private struct PreviewBody: Encodable {
        let lines: [String]
        let retailerID: String?

        enum CodingKeys: String, CodingKey {
            case lines = "p_lines", retailerID = "p_retailer_id"
        }

        func encode(to encoder: Encoder) throws {
            var values = encoder.container(keyedBy: CodingKeys.self)
            try values.encode(lines, forKey: .lines)
            // Explizit null, damit PostgREST die Funktion mit beiden Parametern findet.
            try values.encode(retailerID, forKey: .retailerID)
        }
    }

    private struct SubmitBody: Encodable {
        let receipt: ReceiptSubmission

        enum CodingKeys: String, CodingKey {
            case receipt = "p_receipt"
        }
    }

    private struct ErrorBody: Decodable {
        let message: String?
    }
}
