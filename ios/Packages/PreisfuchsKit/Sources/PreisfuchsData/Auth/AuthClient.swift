import Foundation

public struct AuthUser: Sendable, Equatable {
    public let id: UUID
    public let email: String?

    public init(id: UUID, email: String?) {
        self.id = id
        self.email = email
    }
}

public enum AccountSessionState: Sendable {
    case guest
    case signedIn(AuthUser)
    case unknown
}

/// Anmeldung über Dritte (Supabase Auth). Reihenfolge auf dem Anmeldebildschirm: Apple, Google, E-Mail.
public enum SocialProvider: String, Sendable, CaseIterable {
    case apple
    case google

    public var displayName: String {
        switch self {
        case .apple: "Apple"
        case .google: "Google"
        }
    }

    /// Meldung, wenn die Anmeldung scheitert (gleicher Wortlaut wie in der Android-App).
    public var failureMessage: String { "Die Anmeldung mit \(displayName) hat nicht geklappt." }
}

public protocol AuthClient: Sendable {
    func sendEmailCode(to email: String) async throws
    func signInWithPassword(email: String, password: String) async throws -> AuthUser
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser
    /// Natives „Mit Apple anmelden“: ID-Token von Apple und der Rohwert der Nonce (Apple bekam ihren SHA-256-Hash).
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser
    /// Anmeldung im Anmeldefenster des Systems (OAuth mit PKCE). `launch` öffnet die Adresse des Anbieters und
    /// liefert die Rücksprung-Adresse `korblo://auth/callback?code=…`.
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser
    func signOut() async throws
    /// Deletes the signed-in account on the server, then ends the local session.
    func deleteAccount() async throws
    func authStateStream() -> AsyncStream<AccountSessionState>
}

public enum AuthFailure: Error, Equatable, Sendable {
    case invalidCode
    case expired
    case rateLimited
    case network
    /// Abbruch im Anmeldefenster; die App zeigt dazu keine Meldung.
    case cancelled
    case unknown(String)

    public var userMessage: String {
        return switch self {
        case .invalidCode:
            "Der Code stimmt nicht. Prüfe die sechs Ziffern."
        case .expired:
            "Der Code ist abgelaufen. Fordere einen neuen an."
        case .rateLimited:
            "Zu viele Versuche. Bitte warte kurz."
        case .network:
            "Keine Verbindung. Prüfe deine Internetverbindung."
        case .cancelled:
            "Anmeldung abgebrochen."
        case .unknown:
            "Anmeldung fehlgeschlagen. Bitte versuche es später erneut."
        }
    }
}
