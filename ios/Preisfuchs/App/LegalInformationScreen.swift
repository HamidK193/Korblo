import SwiftUI

/// Impressum, Datenschutzerklärung und Support stehen auf korblo.de; die App verlinkt sie.
enum LegalLinks {
    static let imprint = URL(string: "https://korblo.de/impressum/")!
    static let privacy = URL(string: "https://korblo.de/datenschutz/")!
    static let support = URL(string: "https://korblo.de/support/")!
    /// Hilfe, Support und Feedback; das Impressum nennt weiter hallo@korblo.de.
    static let supportMail = URL(string: "mailto:support@korblo.de")!
}

struct LegalInformationScreen: View {
    var body: some View {
        List {
            Group {
                KorbloSection("Anbieter und Datenschutz") {
                    Link("Impressum", destination: LegalLinks.imprint)
                        .accessibilityIdentifier("legal.imprint")
                    Link("Datenschutzerklärung", destination: LegalLinks.privacy)
                        .accessibilityIdentifier("legal.privacy")
                    Link("Hilfe und Kontakt", destination: LegalLinks.support)
                        .accessibilityIdentifier("legal.support")
                    Link("E-Mail an support@korblo.de", destination: LegalLinks.supportMail)
                        .accessibilityIdentifier("legal.supportMail")
                }
                KorbloSection("Lokale Einstellungen") {
                    Text("Standortauswahl, Darstellung, Suchverlauf, Liste und Favoriten werden auf diesem Gerät gespeichert. Ein Konto ist dafür nicht erforderlich.")
                    Text("Teilst du deine Liste, enthält der Link nur Artikelnummern und Mengen, keine Namen, Konten oder Standortdaten.")
                }
                KorbloSection("Verbindungen zu Datenquellen") {
                    Text("Beim Laden von Beobachtungen verbindet sich die App mit dem eingerichteten Datendienst. Produktbilder werden von den angegebenen Bildadressen geladen; dabei wird die IP-Adresse an den jeweiligen Server übertragen. Externe Links öffnen die verlinkte Website.")
                    Text("Wählst du eine Postleitzahl, fragt die App Filialen im Umkreis aus dem Datendienst ab. Kennt sie die Postleitzahl dort nicht, ermittelt der Ortsdienst des Geräts (Apple) ihre ungefähre Lage; dabei geht nur die Postleitzahl hinaus, nicht dein Standort.")
                }
                KorbloSection("Preise und Kennzeichnung") {
                    Text("Preisbeobachtungen können von den Preisen und der Verfügbarkeit in einer Filiale abweichen. Die Rangfolge wird nicht durch Werbung beeinflusst. Werbung wird als „Anzeige“, ein Partnerlink als „Partnerlink“ gekennzeichnet.")
                }
            }
            .listRowBackground(AppColors.card)
        }
        .korbloScreen()
        .navigationTitle("Rechtliches")
        .navigationBarTitleDisplayMode(.inline)
    }
}
