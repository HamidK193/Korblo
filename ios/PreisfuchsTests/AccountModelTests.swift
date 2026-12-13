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
    }
}

private actor DeletionTestAuth: AuthClient {
    nonisolated let user = AuthUser(id: UUID(), email: "test@example.org")
    let failure: AccountDeletionFailure?
    private(set) var deletions = 0

    init(failure: AccountDeletionFailure?) { self.failure = failure }

    func sendEmailCode(to email: String) async throws {}
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signOut() async throws {}

    func deleteAccount() async throws {
        deletions += 1
        if let failure { throw failure }
    }

    nonisolated func authStateStream() -> AsyncStream<AuthUser?> {
        let user = self.user
        return AsyncStream { continuation in
            continuation.yield(user)
            continuation.finish()
        }
    }
}
