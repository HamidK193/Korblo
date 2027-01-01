import SwiftUI

/// „Hilfe & Feedback“ im Profil: häufige Fragen zum Aufklappen und der Kontakt per E-Mail.
/// Vorlage: mobile/src/app/einstellungen/hilfe.tsx. Die Einführung steht im Profil unter „Hilfe“, nicht noch einmal hier.
struct HelpScreen: View {
    /// Aufgeklappte Frage; beim Öffnen ist es die erste.
    @State private var openID: Int? = 0
    @Environment(\.appLanguage) private var language

    /// „support@korblo.de“, aus der Adresse in `LegalLinks`.
    private static let mailAddress = LegalLinks.supportMail.absoluteString.replacingOccurrences(of: "mailto:", with: "")
    private static let feedbackMail = URL(string: LegalLinks.supportMail.absoluteString + "?subject=Feedback%20zu%20Korblo")

    var body: some View {
        ProfilePage {
            questionsGroup
            contactGroup
        }
        .navigationTitle("Hilfe & Feedback")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("help.screen")
    }

    private var questionsGroup: some View {
        KorbloGroup("Häufige Fragen") {
            ForEach(Self.questions) { item in
                HelpQuestionRow(item: item, expanded: openID == item.id, divider: item.id != Self.questions.last?.id) {
                    withAnimation(.snappy(duration: 0.2)) {
                        openID = openID == item.id ? nil : item.id
                    }
                }
            }
        }
    }

    private var contactGroup: some View {
        KorbloGroup("Kontakt", footer: language.text("Ohne Mail-App: Schreib uns an %@.",
                                                      fallback: "Ohne Mail-App: Schreib uns an %@.", Self.mailAddress)) {
            ProfileLinkRow("Feedback per E-Mail", subtitle: "Was können wir verbessern? Welcher Markt fehlt dir?",
                           systemImage: "text.bubble", tint: AppColors.tintOrange,
                           destination: Self.feedbackMail ?? LegalLinks.supportMail)
                .accessibilityIdentifier("help.feedback")
            ProfileLinkRow("Support per E-Mail", subtitle: Self.mailAddress, systemImage: "envelope.fill",
                           tint: AppColors.tintTeal, destination: LegalLinks.supportMail)
                .accessibilityIdentifier("help.supportMail")
            ProfileLinkRow("Hilfe und Kontakt auf korblo.de", systemImage: "questionmark.circle.fill",
                           tint: AppColors.tintTeal, destination: LegalLinks.support, divider: false)
                .accessibilityIdentifier("help.website")
        }
    }

    // MARK: Fragen

    private static let questions: [HelpQuestion] = [
        HelpQuestion(id: 0, question: "Woher kommen die Preise?",
                     answer: "An jedem Preis steht das Datum der Beobachtung. Die Quellen der Preisbeobachtungen findest du unter Profil → Datenquellen."),
        HelpQuestion(id: 1, question: "Warum fehlt mein Markt?",
                     answer: "Für manche Ketten liegen noch keine Preise vor. Unter Profil → Meine Märkte siehst du, welche Märkte im Vergleich sind, und wählst deine aus."),
        HelpQuestion(id: 2, question: "Wie funktioniert der Marktvergleich?",
                     answer: "Korblo addiert je Markt die beobachteten Preise der Artikel im Tab „\(Wording.basket)“. Fehlende Artikel werden nicht eingerechnet, sondern angezeigt. Decken zwei Märkte zusammen alles ab, zeigt Korblo auch diese Aufteilung."),
        HelpQuestion(id: 3, question: "Wie funktioniert Korblo Plus?",
                     answer: "Preisvergleich, Korb und Preise melden sind kostenlos. Unter Profil → Korblo Plus siehst du die Funktionen und nach der Anmeldung den Plus-Status deines Kontos."),
        HelpQuestion(id: 4, question: "Wie lösche ich meine Daten?",
                     answer: "Mit Konto: Profil → Konto → Konto löschen. Ohne Konto liegen deine Daten nur auf diesem Gerät."),
    ]

}

private struct HelpQuestion: Identifiable, Sendable {
    let id: Int
    let question: String
    let answer: String
}

/// Frage als Zeile; ein Tipp klappt die Antwort auf oder zu.
private struct HelpQuestionRow: View {
    let item: HelpQuestion
    let expanded: Bool
    let divider: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                HStack(alignment: .center, spacing: Metrics.Space.three) {
                    Text(LocalizedStringKey(item.question))
                        .korbloText(15, .semibold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: expanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(AppColors.inkSecondary)
                        .accessibilityHidden(true)
                }
                if expanded {
                    Text(LocalizedStringKey(item.answer))
                        .korbloText(14, relativeTo: .subheadline)
                        .lineSpacing(2)
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .multilineTextAlignment(.leading)
            .padding(Metrics.Inset.card)
            .frame(minHeight: 56)
            .contentShape(Rectangle())
            .overlay(alignment: .bottom) {
                if divider { ProfileDivider() }
            }
        }
        .buttonStyle(.profileRow)
        .accessibilityValue(Text(LocalizedStringKey(expanded ? "aufgeklappt" : "zugeklappt")))
        .accessibilityHint(Text(LocalizedStringKey(expanded ? "Schließt die Antwort" : "Zeigt die Antwort")))
        .accessibilityIdentifier("help.question.\(item.id)")
    }
}
