import AuthenticationServices
import Foundation
import PreisfuchsData
import Supabase

struct SupabaseAuthClient: PreisfuchsData.AuthClient {
    let client: SupabaseClient
    let config: AppConfig

    /// Rücksprung nach der Anmeldung im Browserfenster. Supabase erlaubt `korblo://**`
    /// (supabase/auth-config.json). Das Anmeldefenster fängt die Adresse selbst ab, die App braucht
    /// dafür kein eigenes URL-Schema in der Info.plist.
    static let redirectURL = URL(string: "korblo://auth/callback")!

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

    func signInWithPassword(email: String, password: String) async throws -> PreisfuchsData.AuthUser {
        do {
            let session = try await client.auth.signIn(email: email, password: password)
            return try signedIn(session.user)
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
        guard let user = response.session?.user else {
            throw AuthFailure.unknown("Für dieses Konto ist noch eine Bestätigung nötig")
        }
        return try signedIn(user)
    }

    /// Supabase prüft das Token bei Apple; erlaubt ist die Bundle-ID `de.korblo.app` als Client-ID
    /// (supabase/auth-config.json, `providers.apple`). Kein Secret nötig.
    func signInWithApple(idToken: String, rawNonce: String) async throws -> PreisfuchsData.AuthUser {
        let session: Session
        do {
            session = try await client.auth.signInWithIdToken(
                credentials: OpenIDConnectCredentials(provider: .apple, idToken: idToken, nonce: rawNonce)
            )
        } catch {
            throw map(error)
        }
        return try signedIn(session.user)
    }

    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> PreisfuchsData.AuthUser {
        let session: Session
        do {
            session = try await client.auth.signInWithOAuth(
                provider: provider == .apple ? .apple : .google,
                redirectTo: Self.redirectURL,
                launchFlow: launch
            )
        } catch {
            throw map(error)
        }
        return try signedIn(session.user)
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

    func authStateStream() -> AsyncStream<AccountSessionState> {
        let changes = client.auth.authStateChanges
        return AsyncStream { continuation in
            let task = Task {
                for await (event, session) in changes {
                    if let session, let user = Self.appUser(session.user) {
                        continuation.yield(.signedIn(user))
                    } else if session?.user.isAnonymous == true
                                || (session == nil && (event == .initialSession || event == .signedOut)) {
                        continuation.yield(.guest)
                    } else {
                        continuation.yield(.unknown)
                    }
                }
                continuation.finish()
            }
            continuation.onTermination = { @Sendable _ in task.cancel() }
        }
    }

    /// Ein Konto zählt als angemeldet, wenn es nicht anonym ist und eine E-Mail-Adresse hat
    /// (bei Apple auch die weitergeleitete Adresse „Meine E-Mail-Adresse verbergen“).
    private static func appUser(_ user: User) -> PreisfuchsData.AuthUser? {
        guard user.isAnonymous == false, user.email != nil else { return nil }
        return PreisfuchsData.AuthUser(id: user.id, email: user.email)
    }

    private func signedIn(_ user: User) throws -> PreisfuchsData.AuthUser {
        guard let appUser = Self.appUser(user) else {
            throw AuthFailure.unknown("Für dieses Konto ist noch eine Bestätigung nötig")
        }
        return appUser
    }

    private func map(_ error: Error) -> AuthFailure {
        if error is CancellationError { return .cancelled }
        if let webError = error as? ASWebAuthenticationSessionError, webError.code == .canceledLogin {
            return .cancelled
        }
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
