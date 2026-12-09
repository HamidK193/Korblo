import PreisfuchsDomain
import SwiftUI

struct ProfileScreen: View {
    let model: PriceListModel
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue
    @State private var confirmsDeletion = false

    var body: some View {
        List {
            Group {
                KorbloSection("Konto und Beiträge") {
                    if let user = model.account.user {
                        Text("Angemeldet: \(user.email ?? "E-Mail-Konto")")
                        Button("Abmelden") { Task { await model.account.signOut() } }
                            .disabled(model.account.isWorking)
                        Button(role: .destructive) { confirmsDeletion = true } label: {
                            // Warmes Rot statt System-Rot (Kontrast ab 4,5:1).
                            Text("Konto löschen").foregroundStyle(AppColors.accent)
                        }
                        .disabled(model.account.isWorking)
                        .accessibilityIdentifier("profile.deleteAccount")
                        if model.account.isWorking { ProgressView() }
                        if let message = model.account.message { Text(message).foregroundStyle(AppColors.accent) }
                    } else {
                        NavigationLink("Mit E-Mail anmelden") { LoginScreen(account: model.account, purpose: .account) }
                        if let notice = model.account.notice {
                            Text(notice).foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                    if model.priceAlerts.isAvailable {
                        NavigationLink { PriceAlertsScreen(model: model) } label: {
                            Label("Alarme", systemImage: "bell")
                        }
                        // Neue Treffer, bis „Alarme“ geöffnet wird.
                        .badge(model.priceAlerts.unreadCount)
                        .accessibilityIdentifier("profile.alerts")
                    }
                    PriceReportButton(model: model)
                }
                KorbloSection("Standort") { LocationButton() }
                KorbloSection("Darstellung") {
                    Picker("Darstellung", selection: $appearance) {
                        ForEach(AppearancePreference.allCases) { preference in
                            Text(preference.title).tag(preference.rawValue)
                        }
                    }
                    .accessibilityIdentifier("profile.appearance")
                }
                KorbloSection("Informationen") {
                    NavigationLink("Datenquellen") { DataSourcesScreen(model: model) }
                    NavigationLink("Rechtliches") { LegalInformationScreen() }
                }
                KorbloSection("Über Korblo") {
                    LabeledContent("Daten") {
                        Text(model.origin == .demo ? "Demo" : "Preisbeobachtungen").foregroundStyle(AppColors.inkSecondary)
                    }
                    LabeledContent("Produkte") {
                        Text("\(model.products.count)").foregroundStyle(AppColors.inkSecondary)
                    }
                    Text("Preise sind Beobachtungen und können sich ändern. Das Beobachtungsdatum steht direkt beim jeweiligen Preis, Datenquellen und Lizenzen unter „Datenquellen“.")
                        .font(.footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
        }
        .korbloScreen()
        .navigationTitle("Profil")
        .alert("Konto endgültig löschen?", isPresented: $confirmsDeletion) {
            Button("Konto löschen", role: .destructive) { Task { await model.account.deleteAccount() } }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Dein Konto, deine E-Mail-Adresse und die Listen in deinem Konto werden endgültig gelöscht. Du verlässt alle Familien und Gruppen; Gruppen ohne weitere Mitglieder werden mit ihren Listen gelöscht. Gesendete Preismeldungen und Korrekturen bleiben ohne Verbindung zu deinem Konto erhalten. Liste und Favoriten auf diesem Gerät bleiben bestehen.")
        }
    }
}

