import SwiftUI

/// Impressum, Datenschutzerklärung und Support stehen auf korblo.de; die App verlinkt sie.
enum LegalLinks {
    static let imprint = URL(string: "https://korblo.de/impressum/")!
    static let privacy = URL(string: "https://korblo.de/datenschutz/")!
    static let subscriptionTerms = URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!
    static let support = URL(string: "https://korblo.de/support/")!
    /// Hilfe, Support und Feedback; das Impressum nennt weiter hallo@korblo.de.
    static let supportMail = URL(string: "mailto:support@korblo.de")!
}

/// „Rechtliches“ im Profil: Links zu Impressum, Datenschutz und Support, dazu was die App speichert und wohin
/// sie sich verbindet. Aussehen wie mobile/src/app/einstellungen/rechtliches.tsx.
struct LegalInformationScreen: View {
    var body: some View {
        ProfilePage {
            linksGroup
            localGroup
            connectionsGroup
            labellingGroup
            footer
        }
        .navigationTitle("Rechtliches")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var linksGroup: some View {
        KorbloGroup("Anbieter und Datenschutz") {
            ProfileLinkRow("Impressum", systemImage: "building.2", tint: AppColors.tintGray,
                           destination: LegalLinks.imprint)
                .accessibilityIdentifier("legal.imprint")
            ProfileLinkRow("Datenschutzerklärung", systemImage: "hand.raised", tint: AppColors.tintBlue,
                           destination: LegalLinks.privacy)
                .accessibilityIdentifier("legal.privacy")
            ProfileLinkRow("Hilfe und Kontakt", systemImage: "questionmark.circle", tint: AppColors.tintTeal,
                           destination: LegalLinks.support)
                .accessibilityIdentifier("legal.support")
            ProfileLinkRow("E-Mail an support@korblo.de", systemImage: "envelope", tint: AppColors.tintTeal,
                           destination: LegalLinks.supportMail, divider: false)
                .accessibilityIdentifier("legal.supportMail")
        }
    }

    private var localGroup: some View {
        KorbloGroup("Lokale Einstellungen") {
            ProfileParagraph("Standortauswahl, Darstellung, Suchverlauf, \(Wording.basket) und \(Wording.basketSegmentFavorites) werden auf diesem Gerät gespeichert. Ein Konto ist dafür nicht erforderlich.")
            ProfileParagraph("Bei „\(Wording.shareBasket)“ enthält der Link nur Artikelnummern und Mengen, keine Namen, Konten oder Standortdaten.",
                             divider: false)
        }
    }

    private var connectionsGroup: some View {
        KorbloGroup("Verbindungen zu Datenquellen") {
            ProfileParagraph("Beim Laden von Beobachtungen verbindet sich die App mit dem eingerichteten Datendienst. Produktbilder werden von den angegebenen Bildadressen geladen; dabei wird die IP-Adresse an den jeweiligen Server übertragen. Externe Links öffnen die verlinkte Website.")
            ProfileParagraph("Wählst du eine Postleitzahl, fragt die App Filialen im Umkreis aus dem Datendienst ab. Kennt sie die Postleitzahl dort nicht, ermittelt der Ortsdienst des Geräts (Apple) ihre ungefähre Lage; dabei geht nur die Postleitzahl hinaus, nicht dein Standort.",
                             divider: false)
        }
    }

    private var labellingGroup: some View {
        KorbloGroup("Preise und Kennzeichnung") {
            ProfileParagraph("Preisbeobachtungen können von den Preisen und der Verfügbarkeit in einer Filiale abweichen. Die Rangfolge wird nicht durch Werbung beeinflusst. Werbung wird als „Anzeige“, ein Partnerlink als „Partnerlink“ gekennzeichnet.",
                             divider: false)
        }
    }

    private var footer: some View {
        VStack(spacing: Metrics.Space.one) {
            Text(ProfileAppInfo.versionLine)
                .korbloText(14, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            Text("Alle Markennamen und Logos sind Eigentum der jeweiligen Inhaber.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}
