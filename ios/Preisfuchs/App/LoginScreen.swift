import AuthenticationServices
import PreisfuchsData
import SwiftUI

/// Wofür die Anmeldung gebraucht wird; bestimmt den ersten Satz der Anmeldung.
enum LoginPurpose {
    /// Aus „Preis melden“, „Korrektur melden“ oder dem Kassenbon.
    case report
    /// Aus dem Profil.
    case account
    /// Aus „Preisalarm“ am Produkt oder „Mitteilungen“.
    case priceAlert
    /// Aus „Gemeinsam bearbeiten“, „Gemeinsam einkaufen“ oder „Einladungscode eingeben“.
    case groups

    var intro: String {
        switch self {
        case .report: "Zum Senden einer Nutzermeldung brauchst du ein Konto."
        case .account: "Mit einem Konto meldest du Preise, scannst Kassenbons und nutzt Preisalarme."
        case .priceAlert: "Für Preisalarme brauchst du ein Konto. Deine Alarme liegen dann in deinem Konto."
        case .groups: "Zum gemeinsamen Einkaufen brauchst du ein Konto. Danach geht es direkt weiter."
        }
    }
}

/// Anmeldung für Profil, Preismeldungen, Kassenbon und Preisalarme, wie in der Android-App
/// (mobile/src/components/login-panel.tsx): erst „Anmelden oder registrieren“ mit Apple, Google oder E-Mail,
/// bei E-Mail danach Adresse und Einmal-Code. Ein neues Konto entsteht bei der ersten Anmeldung.
/// Apple-Richtlinie 4.8: Mit Google steht „Mit Apple anmelden“ immer dabei, und zwar zuerst.
struct LoginScreen: View {
    let account: AccountModel
    var purpose = LoginPurpose.report
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession
    /// Nach „Mit E-Mail fortfahren“: Feld für die Adresse statt der drei Anmeldewege.
    @State private var usesEmail = false
    /// Rohwert der Nonce der laufenden Apple-Anmeldung (Apple bekommt nur den Hash).
    @State private var appleNonce: String?
    @State private var email = ""
    @State private var usesPassword = false
    @State private var password = ""
    @State private var code = ""
    @State private var sentTo: String?
    /// Nach „Neuen Code senden“: kurze Bestätigung, bis ein Fehler oder eine andere Adresse kommt.
    @State private var resent = false

    var body: some View {
        ProfilePage(spacing: Metrics.Space.four) {
            if !account.isAvailable {
                unavailable
            } else if let user = account.user {
                signedIn(user)
            } else {
                form
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle("Anmelden")
        .navigationBarTitleDisplayMode(.inline)
        .onDisappear {
            password = ""
            account.clearMessage()
        }
    }

    // MARK: Zustände

    private var unavailable: some View {
        VStack(spacing: Metrics.Space.three) {
            IconBadge(systemImage: "person.crop.circle.badge.exclamationmark")
            Text("Die Anmeldung ist im Demo-Modus nicht verfügbar. Dafür wird eine konfigurierte Verbindung zu Korblo benötigt.")
                .korbloText(14, relativeTo: .subheadline)
                .lineSpacing(3)
                .foregroundStyle(AppColors.inkSecondary)
                .multilineTextAlignment(.center)
                .accessibilityIdentifier("login.unavailable")
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Metrics.Inset.empty)
    }

    private func signedIn(_ user: AuthUser) -> some View {
        VStack(spacing: Metrics.Space.three) {
            IconBadge(systemImage: "person.crop.circle.badge.checkmark")
            Text("Angemeldet als \(user.email ?? "E-Mail-Konto")")
                .korbloText(17, .bold, relativeTo: .headline)
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.center)
                .accessibilityIdentifier("login.signedIn")
            Button("Zurück") { dismiss() }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("login.back")
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Metrics.Inset.empty)
    }

    // MARK: Anmeldung

    @ViewBuilder
    private var form: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if let sentTo {
                heading("Code eingeben")
                codeStep(sentTo)
            } else if usesEmail {
                heading("Mit E-Mail fortfahren")
                if !usesPassword {
                    Text("Wir schicken dir einen Code per E-Mail. Ein Passwort brauchst du nicht.")
                        .korbloText(15, relativeTo: .subheadline)
                        .lineSpacing(2)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                emailStep
            } else {
                providerStep
            }
        }
        .disabled(account.isWorking)
        if account.isWorking {
            ProgressView("Anmeldung läuft …")
                .tint(AppColors.accent)
                .frame(maxWidth: .infinity)
        }
        if let message = account.message {
            Text(LocalizedStringKey(message))
                .korbloText(14, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.danger)
                .accessibilityIdentifier("login.message")
        }
    }

    private func heading(_ title: String) -> some View {
        Text(LocalizedStringKey(title))
            .korbloDisplay(24, relativeTo: .title2)
            .foregroundStyle(AppColors.ink)
            .accessibilityAddTraits(.isHeader)
    }

    /// Drei Wege in fester Reihenfolge: Apple, Google, E-Mail.
    @ViewBuilder
    private var providerStep: some View {
        heading("Anmelden oder registrieren")
        Text(LocalizedStringKey(purpose.intro))
            .korbloText(15, relativeTo: .subheadline)
            .lineSpacing(2)
            .foregroundStyle(AppColors.inkSecondary)
        VStack(spacing: Metrics.Space.three) {
            SignInWithAppleButton(.continue) { request in
                let nonce = AppleSignInNonce.random()
                appleNonce = nonce
                request.requestedScopes = [.email]
                request.nonce = AppleSignInNonce.sha256(nonce)
            } onCompletion: { result in
                finishApple(result)
            }
            .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
            // Der Stil wechselt sonst nicht mit Hell/Dunkel.
            .id(colorScheme)
            .frame(height: LoginButtonMetrics.height)
            .clipShape(Capsule())
            .accessibilityIdentifier("login.apple")
            Button {
                signInWithGoogle()
            } label: {
                Label { Text("Mit Google fortfahren") } icon: { GoogleLogo() }
            }
            .buttonStyle(LoginProviderButtonStyle())
            .accessibilityIdentifier("login.google")
            Button {
                account.clearMessage()
                usesEmail = true
            } label: {
                Label("Mit E-Mail fortfahren", systemImage: "envelope.fill")
            }
            .buttonStyle(LoginProviderButtonStyle())
            .accessibilityIdentifier("login.withEmail")
        }
        .padding(.top, Metrics.Space.one)
        Text("Neu bei Korblo? Wähle einfach einen Weg, dein Konto entsteht bei der ersten Anmeldung.")
            .korbloText(12, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
        privacyLink
    }

    private func finishApple(_ result: Result<ASAuthorization, any Error>) {
        let nonce = appleNonce
        appleNonce = nil
        switch result {
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let token = String(data: tokenData, encoding: .utf8),
                  let nonce else {
                account.socialSignInFailed(.apple, cancelled: false)
                return
            }
            Task {
                if await account.signInWithApple(idToken: token, rawNonce: nonce) { dismiss() }
            }
        case .failure(let error):
            account.socialSignInFailed(.apple, cancelled: (error as? ASAuthorizationError)?.code == .canceled)
        }
    }

    private func signInWithGoogle() {
        let browser = LoginBrowser(session: webAuthenticationSession)
        Task {
            if await account.signInWithBrowser(.google, launch: { url in try await browser.open(url) }) {
                dismiss()
            }
        }
    }

    private var privacyLink: some View {
        Link(destination: LegalLinks.privacy) {
            Text("Mehr in der Datenschutzerklärung")
                .underline()
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.accent)
                .frame(minHeight: Metrics.touch, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("login.privacy")
    }

    @ViewBuilder
    private var emailStep: some View {
        TextField("E-Mail-Adresse", text: $email)
            .keyboardType(.emailAddress)
            .textContentType(.emailAddress)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .accessibilityIdentifier("login.email")
            .profileInput()
        if usesPassword {
            SecureField("Passwort", text: $password)
                .textContentType(.password)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .accessibilityIdentifier("login.password")
                .profileInput()
            Button("Anmelden") {
                let input = password
                password = ""
                Task {
                    if await account.signInWithPassword(email: email, password: input) { dismiss() }
                }
            }
            .buttonStyle(.korbloPrimary)
            .disabled(LoginInput.normalizedEmail(email) == nil || password.isEmpty)
            .accessibilityIdentifier("login.passwordSubmit")
        } else {
            requestCode
        }
        Button {
            password = ""
            usesPassword.toggle()
            account.clearMessage()
        } label: {
            if usesPassword { Text("Mit E-Mail-Code anmelden") } else { Text("Mit Passwort anmelden") }
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("login.switchMethod")
        Button("Andere Anmeldeart wählen") {
            account.clearMessage()
            password = ""
            usesPassword = false
            usesEmail = false
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("login.otherMethod")
        privacyLink
    }

    @ViewBuilder
    private var requestCode: some View {
        Button("Code senden") {
            guard let normalized = LoginInput.normalizedEmail(email) else { return }
            Task {
                if await account.sendCode(to: normalized) { sentTo = normalized }
            }
        }
        .buttonStyle(.korbloPrimary)
        .disabled(LoginInput.normalizedEmail(email) == nil)
        .accessibilityIdentifier("login.sendCode")
        Text("Mit dem Code meldest du dich an. Ist die E-Mail-Adresse neu, legt Korblo dabei ein Konto an.")
            .korbloText(12, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
    }

    @ViewBuilder
    private func codeStep(_ address: String) -> some View {
        Text("Code gesendet an \(address). Gib die sechs Ziffern aus der E-Mail ein.")
            .korbloText(14, relativeTo: .subheadline)
            .foregroundStyle(AppColors.ink)
        TextField("Genau 6 Ziffern", text: $code)
            .keyboardType(.numberPad)
            .textContentType(.oneTimeCode)
            .accessibilityIdentifier("login.code")
            .profileInput()
        Button("Anmelden") {
            Task {
                if await account.verify(email: address, code: code) { dismiss() }
            }
        }
        .buttonStyle(.korbloPrimary)
        .disabled(!LoginInput.isValidCode(code))
        .accessibilityIdentifier("login.verify")
        Button("Neuen Code senden") {
            Task { resent = await account.sendCode(to: address) }
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("login.resend")
        if resent && account.message == nil {
            Text("Neuer Code gesendet. Es gilt nur der neueste Code.")
                .korbloText(13, .semibold, relativeTo: .footnote)
                .foregroundStyle(AppColors.savings)
                .frame(maxWidth: .infinity)
                .accessibilityIdentifier("login.resent")
        }
        Button("Andere E-Mail verwenden") {
            sentTo = nil
            code = ""
            resent = false
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("login.changeEmail")
    }
}
