import Foundation
import PreisfuchsData
import Supabase

/// Shared pieces for requests made with the signed-in user's token (reports, feedback, account deletion).
enum SupabaseUserRequests {
    /// auth.session refreshes expired sessions. A UI login flag is never authorization.
    static func session(client: SupabaseClient) -> @Sendable () async throws -> PriceReportSession? {
        return {
            let session = try await client.auth.session
            return PriceReportSession(accessToken: session.accessToken, email: session.user.email,
                                      isAnonymous: session.user.isAnonymous != false, userID: session.user.id)
        }
    }

    static let transport: PriceReportHTTP.Transport = { request in
        // Do not follow redirects carrying a session token to another endpoint.
        let session = URLSession(configuration: .ephemeral, delegate: UserRequestRedirectPolicy(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw PriceReportFailure.server }
        return (data, response)
    }
}

private final class UserRequestRedirectPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
