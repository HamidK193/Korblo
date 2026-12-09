import PreisfuchsDomain
import SwiftUI

struct ProfileScreen: View {
    let model: PriceListModel
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue
    @State private var confirmsDeletion = false

    var body: some View {
        List {
            Section("Konto und Beiträge") {
                if let user = model.account.user {
                    Text("Angemeldet: \(user.email ?? "E-Mail-Konto")")
                    Button("Abmelden") { Task { await model.account.signOut() } }
                        .disabled(model.account.isWorking)
                    Button("Konto löschen", role: .destructive) { confirmsDeletion = true }
                        .disabled(model.account.isWorking)
                        .accessibilityIdentifier("profile.deleteAccount")
                    if model.account.isWorking { ProgressView() }
                    if let message = model.account.message { Text(message).foregroundStyle(.red) }
                } else {
                    NavigationLink("Mit E-Mail anmelden") { LoginScreen(account: model.account) }
                    if let notice = model.account.notice {
                        Text(notice).foregroundStyle(AppColors.inkSecondary)
                    }
                }
                PriceReportButton(model: model)
            }
            Section("Standort") { LocationButton() }
            Section("Darstellung") {
                Picker("Farbschema", selection: $appearance) {
                    ForEach(AppearancePreference.allCases) { preference in
                        Text(preference.title).tag(preference.rawValue)
                    }
                }
                .accessibilityIdentifier("profile.appearance")
            }
            Section("Informationen") {
                NavigationLink("Datenquellen") { DataSourcesScreen(model: model) }
                NavigationLink("Rechtliches") { LegalInformationScreen() }
            }
            Section("Über Korblo") {
                LabeledContent("Daten", value: model.origin == .demo ? "Demo" : "Preisbeobachtungen")
                LabeledContent("Produkte", value: "\(model.products.count)")
                Text("Preise sind Beobachtungen und können sich ändern. Das Beobachtungsdatum steht direkt beim jeweiligen Preis, Datenquellen und Lizenzen unter „Datenquellen“.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Profil")
        .alert("Konto endgültig löschen?", isPresented: $confirmsDeletion) {
            Button("Konto löschen", role: .destructive) { Task { await model.account.deleteAccount() } }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Dein Konto, deine E-Mail-Adresse und die Listen in deinem Konto werden endgültig gelöscht. Du verlässt alle Familien und Gruppen; Gruppen ohne weitere Mitglieder werden mit ihren Listen gelöscht. Gesendete Preismeldungen und Korrekturen bleiben ohne Verbindung zu deinem Konto erhalten. Einkaufsliste und Favoriten auf diesem Gerät bleiben bestehen.")
        }
    }
}

