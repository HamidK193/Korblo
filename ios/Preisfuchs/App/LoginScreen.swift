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

    var intro: String {
        switch self {
        case .report: "Zum Senden einer Nutzermeldung brauchst du eine Anmeldung per E-Mail-Code."
        case .account: "Melde dich mit einem Code an, den wir dir per E-Mail schicken."
        case .priceAlert: "Für Preisalarme brauchst du eine Anmeldung per E-Mail-Code. Deine Alarme liegen dann in deinem Konto."
        }
    }
}

/// Anmeldung per E-Mail-Code für Profil, Preismeldungen, Kassenbon und Preisalarme
/// (Aussehen wie mobile/src/components/login-panel.tsx: Feld, Hauptknopf, kurze Hinweise).
struct LoginScreen: View {
    let account: AccountModel
    var purpose = LoginPurpose.report
    @Environment(\.dismiss) private var dismiss
    @State private var email = ""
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
        .navigationTitle("Mit E-Mail anmelden")
        .navigationBarTitleDisplayMode(.inline)
        .onDisappear { account.clearMessage() }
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
            Text(sentTo == nil ? "Deine E-Mail-Adresse" : "Code eingeben")
                .font(.display(24, relativeTo: .title2))
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            Text(purpose.intro)
                .korbloText(15, relativeTo: .subheadline)
                .lineSpacing(2)
                .foregroundStyle(AppColors.inkSecondary)
            if let sentTo {
                codeStep(sentTo)
            } else {
                emailStep
            }
        }
        .disabled(account.isWorking)
        if account.isWorking {
            ProgressView("Anmeldung läuft …")
                .tint(AppColors.accent)
                .frame(maxWidth: .infinity)
        }
        if let message = account.message {
            Text(message)
                .korbloText(14, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.danger)
                .accessibilityIdentifier("login.message")
        }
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
