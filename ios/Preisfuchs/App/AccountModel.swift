import Foundation
import Observation
import PreisfuchsData

@MainActor
@Observable
final class AccountModel {
    private let auth: (any AuthClient)?
    private(set) var user: AuthUser?
    // Ein leeres Konto vor der Erstsitzung oder nach einem Sitzungsfehler ist kein bestätigter Gast.
    private(set) var hasResolvedSession = false
    private(set) var sessionRevision = 0
    private(set) var isWorking = false
    private(set) var message: String?
    /// Confirmation after the account was deleted; shown instead of an error.
    private(set) var notice: String?
    var isAvailable: Bool { auth != nil }

    init(auth: (any AuthClient)?) { self.auth = auth }

    func observe() async {
        guard let auth else { return }
        for await state in auth.authStateStream() {
            guard !Task.isCancelled else { return }
            switch state {
            case .guest: applySession(nil)
            case .signedIn(let user): applySession(user)
            case .unknown: invalidateSession()
            }
        }
    }

    private func applySession(_ user: AuthUser?) {
        if !hasResolvedSession || self.user?.id != user?.id { sessionRevision += 1 }
        self.user = user
        hasResolvedSession = true
    }

    func sendCode(to email: String) async -> Bool {
        guard let auth, !isWorking, LoginInput.normalizedEmail(email) != nil else { return false }
        isWorking = true
        message = nil
        notice = nil
        defer { isWorking = false }
        do {
            try await auth.sendEmailCode(to: email)
            return true
        } catch {
            message = (error as? AuthFailure ?? .network).userMessage
            return false
        }
    }

    func verify(email: String, code: String) async -> Bool {
        guard let auth, !isWorking, LoginInput.isValidCode(code) else { return false }
        isWorking = true
        message = nil
        defer { isWorking = false }
        do {
            applySession(try await auth.verifyEmailCode(email: email, code: code))
            return true
        } catch {
            message = (error as? AuthFailure ?? .network).userMessage
            return false
        }
    }

    func signInWithPassword(email: String, password: String) async -> Bool {
        guard let address = LoginInput.normalizedEmail(email), !password.isEmpty else { return false }
        return await signIn(failureMessage: "Anmeldung fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.") { auth in
            try await auth.signInWithPassword(email: address, password: password)
        }
    }

    /// Natives „Mit Apple anmelden“ nach dem Systemfenster.
    func signInWithApple(idToken: String, rawNonce: String) async -> Bool {
        await signIn(failureMessage: SocialProvider.apple.failureMessage) { auth in
            try await auth.signInWithApple(idToken: idToken, rawNonce: rawNonce)
        }
    }

    /// Anmeldung im Anmeldefenster des Systems (Google; Apple nur, falls das native Fenster fehlt).
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async -> Bool {
        await signIn(failureMessage: provider.failureMessage) { auth in
            try await auth.signInWithBrowser(provider, launch: launch)
        }
    }

    /// Das Apple-Fenster endete ohne Anmeldung. Abbruch bleibt still, sonst kommt die Meldung wie bei Android.
    func socialSignInFailed(_ provider: SocialProvider, cancelled: Bool) {
        notice = nil
        message = cancelled ? nil : provider.failureMessage
    }

    private func signIn(
        failureMessage: String,
        _ action: (any AuthClient) async throws -> AuthUser
    ) async -> Bool {
        guard let auth, !isWorking else { return false }
        isWorking = true
        message = nil
        notice = nil
        defer { isWorking = false }
        do {
            applySession(try await action(auth))
            return true
        } catch {
            switch error as? AuthFailure {
            case .cancelled?: message = nil
            case .network?: message = AuthFailure.network.userMessage
            case .rateLimited?: message = AuthFailure.rateLimited.userMessage
            default: message = failureMessage
            }
            return false
        }
    }

    /// Beim Verlassen der Anmeldung: Eine alte Meldung (z. B. „Code falsch“) steht beim nächsten Öffnen nicht mehr da.
    func clearMessage() {
        message = nil
    }

    private func invalidateSession() {
        if hasResolvedSession { sessionRevision += 1 }
        hasResolvedSession = false
        user = nil
    }

    func requireLogin() {
        invalidateSession()
        message = PriceReportFailure.loginRequired.userMessage
    }

    func signOut() async {
        guard let auth, !isWorking else { return }
        isWorking = true
        defer { isWorking = false }
        do {
            try await auth.signOut()
            applySession(nil)
            message = nil
        } catch {
            message = (error as? AuthFailure ?? .network).userMessage
        }
    }

    /// Deletes the account on the server (App Store 5.1.1(v)); local lists stay on this device.
    @discardableResult
    func deleteAccount() async -> Bool {
        guard let auth, user != nil, !isWorking else { return false }
        isWorking = true
        message = nil
        notice = nil
        defer { isWorking = false }
        do {
            try await auth.deleteAccount()
            applySession(nil)
            notice = "Dein Konto wurde gelöscht."
            return true
        } catch is CancellationError {
            return false
        } catch {
            let failure = error as? AccountDeletionFailure ?? (error is URLError ? .network : .server)
            message = failure.userMessage
            return false
        }
    }
}
