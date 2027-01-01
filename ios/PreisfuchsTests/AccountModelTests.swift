import Foundation
import PreisfuchsData
import Testing
@testable import Preisfuchs

@Suite("Konto löschen im App-Modell")
@MainActor
struct AccountModelTests {
    @Test("Erfolgreiches Löschen meldet ab und bestätigt")
    func deletion() async {
        let auth = DeletionTestAuth(failure: nil)
        let account = AccountModel(auth: auth)
        await account.observe()
        #expect(account.user != nil)
        #expect(await account.deleteAccount())
        #expect(account.user == nil)
        #expect(account.notice == "Dein Konto wurde gelöscht.")
        #expect(account.message == nil)
        #expect(await auth.deletions == 1)
        // Ohne Anmeldung wird nichts mehr gesendet.
        #expect(!(await account.deleteAccount()))
        #expect(await auth.deletions == 1)
    }

    @Test("Fehler bleiben sichtbar, das Konto bleibt angemeldet")
    func failures() async {
        for failure in [AccountDeletionFailure.network, .server, .loginRequired] {
            let account = AccountModel(auth: DeletionTestAuth(failure: failure))
            await account.observe()
            #expect(!(await account.deleteAccount()))
            #expect(account.user != nil)
            #expect(account.message == failure.userMessage)
            #expect(account.notice == nil)
            #expect(!account.isWorking)
        }
    }

    @Test("Beim Verlassen der Anmeldung verschwindet eine alte Meldung")
    func clearMessage() async {
        let account = AccountModel(auth: DeletionTestAuth(failure: .network))
        await account.observe()
        #expect(!(await account.deleteAccount()))
        #expect(account.message != nil)
        account.clearMessage()
        #expect(account.message == nil)
        #expect(account.user != nil)
    }

    @Test("Demo-Modus ohne Anmeldedienst löscht nichts")
    func unavailable() async {
        let account = AccountModel(auth: nil)
        #expect(!(await account.deleteAccount()))
        #expect(account.message == nil)
        #expect(!(await account.signInWithApple(idToken: "token", rawNonce: "nonce")))
    }
}

@Suite("Anmeldung mit Apple, Google und Passwort")
@MainActor
struct SocialSignInTests {
    @Test("Anmeldung normalisiert nur die Adresse und prüft das Passwort unverändert")
    func passwordLogin() async {
        let auth = SocialTestAuth(outcome: .success)
        let account = AccountModel(auth: auth)
        #expect(!(await account.signInWithPassword(email: "invalid", password: "example")))
        #expect(!(await account.signInWithPassword(email: "test@example.org", password: "")))
        #expect(!(await account.signInWithPassword(email: "test@example.org", password: "invalid")))
        #expect(account.user == nil)
        #expect(account.message == "Anmeldung fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.")
        #expect(await account.signInWithPassword(email: " Test@Example.org ", password: " with spaces "))
        #expect(await auth.calls == ["password:test@example.org"])
        #expect(account.user == auth.user)
        #expect(account.message == nil)
        #expect(!account.isWorking)
    }

    @Test("Apple meldet an und gibt Token und Nonce unverändert weiter")
    func apple() async {
        let auth = SocialTestAuth(outcome: .success)
        let account = AccountModel(auth: auth)
        #expect(await account.signInWithApple(idToken: "id-token", rawNonce: "raw"))
        #expect(account.user?.email == "test@example.org")
        #expect(account.message == nil)
        #expect(!account.isWorking)
        #expect(await auth.calls == ["apple:id-token:raw"])
    }

    @Test("Google läuft über das Anmeldefenster und meldet an")
    func google() async {
        let auth = SocialTestAuth(outcome: .success)
        let account = AccountModel(auth: auth)
        let opened = await account.signInWithBrowser(.google) { url in
            URL(string: "korblo://auth/callback?code=abc&from=\(url.host() ?? "")")!
        }
        #expect(opened)
        #expect(account.user != nil)
        #expect(await auth.calls == ["browser:google:korblo://auth/callback?code=abc&from=example.org"])
    }

    @Test("Abbruch bleibt still, Fehler nennen den Anbieter, ohne Netz die Netzmeldung")
    func failures() async {
        let cancelled = AccountModel(auth: SocialTestAuth(outcome: .failure(.cancelled)))
        #expect(!(await cancelled.signInWithApple(idToken: "t", rawNonce: "n")))
        #expect(cancelled.message == nil)
        #expect(cancelled.user == nil)

        let failed = AccountModel(auth: SocialTestAuth(outcome: .failure(.unknown("x"))))
        #expect(!(await failed.signInWithBrowser(.google) { $0 }))
        #expect(failed.message == "Die Anmeldung mit Google hat nicht geklappt.")

        let offline = AccountModel(auth: SocialTestAuth(outcome: .failure(.network)))
        #expect(!(await offline.signInWithApple(idToken: "t", rawNonce: "n")))
        #expect(offline.message == AuthFailure.network.userMessage)
    }

    @Test("Ende des Apple-Fensters ohne Anmeldung")
    func appleWindow() {
        let account = AccountModel(auth: SocialTestAuth(outcome: .success))
        account.socialSignInFailed(.apple, cancelled: true)
        #expect(account.message == nil)
        account.socialSignInFailed(.apple, cancelled: false)
        #expect(account.message == "Die Anmeldung mit Apple hat nicht geklappt.")
    }

    @Test("Nonce: zufällig, 64 Hex-Zeichen, SHA-256 wie Apple ihn erwartet")
    func nonce() {
        let first = AppleSignInNonce.random()
        #expect(first.count == 64)
        #expect(first.allSatisfy { $0.isHexDigit })
        #expect(first != AppleSignInNonce.random())
        #expect(AppleSignInNonce.sha256("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }
}

private actor SocialTestAuth: AuthClient {
    enum Outcome: Sendable {
        case success
        case failure(AuthFailure)
    }

    nonisolated let user = AuthUser(id: UUID(), email: "test@example.org")
    let outcome: Outcome
    private(set) var calls: [String] = []

    init(outcome: Outcome) { self.outcome = outcome }

    private func finish(_ call: String) throws -> AuthUser {
        calls.append(call)
        if case .failure(let failure) = outcome { throw failure }
        return user
    }

    func sendEmailCode(to email: String) async throws {}
    func signInWithPassword(email: String, password: String) async throws -> AuthUser {
        guard password == " with spaces " else { throw AuthFailure.unknown("test") }
        return try finish("password:\(email)")
    }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser {
        try finish("apple:\(idToken):\(rawNonce)")
    }
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser {
        let callback = try await launch(URL(string: "https://example.org/authorize")!)
        return try finish("browser:\(provider.rawValue):\(callback.absoluteString)")
    }
    func signOut() async throws {}
    func deleteAccount() async throws {}
    nonisolated func authStateStream() -> AsyncStream<AccountSessionState> {
        AsyncStream { $0.finish() }
    }
}

private actor DeletionTestAuth: AuthClient {
    nonisolated let user = AuthUser(id: UUID(), email: "test@example.org")
    let failure: AccountDeletionFailure?
    private(set) var deletions = 0

    init(failure: AccountDeletionFailure?) { self.failure = failure }

    func sendEmailCode(to email: String) async throws {}
    func signInWithPassword(email: String, password: String) async throws -> AuthUser { throw AuthFailure.network }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser { user }
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser { user }
    func signOut() async throws {}

    func deleteAccount() async throws {
        deletions += 1
        if let failure { throw failure }
    }

    nonisolated func authStateStream() -> AsyncStream<AccountSessionState> {
        let user = self.user
        return AsyncStream { continuation in
            continuation.yield(.signedIn(user))
            continuation.finish()
        }
    }
}
