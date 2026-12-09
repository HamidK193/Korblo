import Foundation
import PreisfuchsData
import Supabase

struct SupabaseAuthClient: PreisfuchsData.AuthClient {
    let client: SupabaseClient
    let config: AppConfig

    func sendEmailCode(to email: String) async throws {
        guard let normalizedEmail = LoginInput.normalizedEmail(email) else {
            throw AuthFailure.unknown("Ungültige E-Mail-Adresse")
        }
        do {
            try await client.auth.signInWithOTP(email: normalizedEmail, shouldCreateUser: true)
        } catch {
            throw map(error)
        }
    }

    func verifyEmailCode(email: String, code: String) async throws -> PreisfuchsData.AuthUser {
        guard let normalizedEmail = LoginInput.normalizedEmail(email), LoginInput.isValidCode(code) else {
            throw AuthFailure.invalidCode
        }
        let response: AuthResponse
        do {
            response = try await client.auth.verifyOTP(email: normalizedEmail, token: code, type: .email)
        } catch {
            throw map(error)
        }
        guard let user = response.session?.user, user.isAnonymous == false, user.email != nil else {
            throw AuthFailure.unknown("Für dieses Konto ist noch eine Bestätigung nötig")
        }
        return PreisfuchsData.AuthUser(id: user.id, email: user.email)
    }

    func signOut() async throws {
        do {
            try await client.auth.signOut(scope: .local)
        } catch {
            throw map(error)
        }
    }

    /// RPC `delete_my_account` (leaves all groups, removes the auth user), then drops the local session.
    func deleteAccount() async throws {
        let http = AccountDeletionHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                                       transport: SupabaseUserRequests.transport)
        try await http.deleteAccount()
        // The user no longer exists on the server; signOut removes the stored session first
        // and ignores the expected 401/403/404 from the logout endpoint.
        try? await client.auth.signOut(scope: .local)
    }

    func authStateStream() -> AsyncStream<PreisfuchsData.AuthUser?> {
        let changes = client.auth.authStateChanges
        return AsyncStream { continuation in
            let task = Task {
                for await (_, session) in changes {
                    let user = session.flatMap { session -> PreisfuchsData.AuthUser? in
                        guard session.user.isAnonymous == false, session.user.email != nil else { return nil }
                        return PreisfuchsData.AuthUser(id: session.user.id, email: session.user.email)
                    }
                    continuation.yield(user)
                }
            }
            continuation.onTermination = { @Sendable _ in task.cancel() }
        }
    }

    private func map(_ error: Error) -> AuthFailure {
        guard let authError = error as? AuthError else {
            return error is URLError ? .network : .unknown("Supabase-Anmeldung fehlgeschlagen")
        }
        if authError.errorCode == .otpExpired { return .expired }
        if authError.errorCode == .overRequestRateLimit || authError.errorCode == .overEmailSendRateLimit {
            return .rateLimited
        }
        if authError.errorCode == .validationFailed { return .invalidCode }
        return .unknown("Supabase-Anmeldung fehlgeschlagen")
    }
}
