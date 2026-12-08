import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Optional photo upload into the private bucket, then RPC `send_product_feedback`.
public struct ProductFeedbackHTTP: Sendable {
    public static let photoBucket = "feedback-photos"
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

    public func send(_ draft: ProductFeedbackDraft, photo: ProductFeedbackPhoto?,
                     now: Date = .now) async throws -> ProductFeedbackReceipt {
        let current = try await signedInSession()
        var photoPath: String?
        if let photo {
            guard let userID = current.userID else { throw ProductFeedbackFailure.loginRequired }
            photoPath = ProductFeedbackValidation.photoPath(userID: userID, fileID: makeFileID(),
                                                            fileExtension: photo.fileExtension)
        }
        // Validate everything before anything leaves the device.
        let payload = try draft.payload(photoPath: photoPath, now: now)
        if let photo, let photoPath {
            try await upload(photo, to: photoPath, token: current.accessToken)
        }
        return try await post(payload, token: current.accessToken)
    }

    private func signedInSession() async throws -> PriceReportSession {
        let current: PriceReportSession?
        do { current = try await session() }
        catch is CancellationError { throw CancellationError() }
        catch is URLError { throw ProductFeedbackFailure.network }
        catch { throw ProductFeedbackFailure.loginRequired }
        guard let current, !current.isAnonymous,
              let email = current.email, LoginInput.normalizedEmail(email) != nil,
              !current.accessToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              current.accessToken != config.anonKey else { throw ProductFeedbackFailure.loginRequired }
        return current
    }

    private func makeRequest(_ path: String, token: String, contentType: String) -> URLRequest {
        var request = URLRequest(url: config.supabaseURL.appendingPathComponent(path))
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue(config.anonKey, forHTTPHeaderField: "apikey")
        request.setValue(contentType, forHTTPHeaderField: "Content-Type")
        return request
    }

    private func upload(_ photo: ProductFeedbackPhoto, to path: String, token: String) async throws {
        var request = makeRequest("storage/v1/object/\(Self.photoBucket)/\(path)", token: token, contentType: photo.contentType)
        request.timeoutInterval = 60
        request.setValue("false", forHTTPHeaderField: "x-upsert")
        request.httpBody = photo.data
        let response: HTTPURLResponse
        do { response = try await transport(request).1 }
        catch is CancellationError { throw CancellationError() }
        catch { throw ProductFeedbackFailure.network }
        switch response.statusCode {
        case 200, 201: return
        case 401: throw ProductFeedbackFailure.loginRequired
        case 413: throw ProductFeedbackFailure.photoTooLarge
        default: throw ProductFeedbackFailure.photoUpload
        }
    }

    private func post(_ payload: ProductFeedbackPayload, token: String) async throws -> ProductFeedbackReceipt {
        var request = makeRequest("rest/v1/rpc/send_product_feedback", token: token, contentType: "application/json")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = try JSONEncoder().encode(payload)
        let data: Data
        let response: HTTPURLResponse
        do { (data, response) = try await transport(request) }
        catch is CancellationError { throw CancellationError() }
        catch { throw ProductFeedbackFailure.network }

        if response.statusCode == 200 || response.statusCode == 201 {
            guard let receipt = Self.receipt(from: data), receipt.status == "open" else {
                throw ProductFeedbackFailure.server
            }
            return receipt
        }
        if response.statusCode == 401 || response.statusCode == 403 { throw ProductFeedbackFailure.loginRequired }
        let message = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.message ?? ""
        throw Self.failure(forMessage: message)
    }

    private static func receipt(from data: Data) -> ProductFeedbackReceipt? {
        let decoder = JSONDecoder()
        if let rows = try? decoder.decode([ProductFeedbackReceipt].self, from: data) { return rows.first }
        return try? decoder.decode(ProductFeedbackReceipt.self, from: data)
    }

    /// PostgREST returns raised exceptions as `{"message": "..."}`.
    static func failure(forMessage message: String) -> ProductFeedbackFailure {
        let prefix = "invalid_field:"
        if message.hasPrefix(prefix) {
            let field = String(message.dropFirst(prefix.count))
            return .invalidField(field.hasPrefix("p_") ? String(field.dropFirst(2)) : field)
        }
        switch message {
        case "photo_missing": return .photoUpload
        case "duplicate": return .duplicate
        case "rate_limited": return .rateLimited
        case "login_required": return .loginRequired
        default: return .server
        }
    }

    private struct ErrorBody: Decodable {
        let message: String?
    }
}
