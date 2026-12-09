import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Alarme“ im Profil: alle Preisalarme des Kontos mit heutigem Bestpreis und Treffern.
/// Beim Öffnen werden neue Treffer als gesehen markiert (docs/PREISALARME.md).
struct PriceAlertsScreen: View {
    let model: PriceListModel
    @State private var pendingDelete: PriceAlert?

    private var alerts: PriceAlertsModel { model.priceAlerts }

    var body: some View {
        List {
            Group {
                if !alerts.isAvailable {
                    Text(PriceAlertFailure.unavailable.userMessage)
                        .accessibilityIdentifier("alerts.unavailable")
                } else if model.account.user == nil {
                    KorbloSection("Anmeldung") {
                        Text(PriceAlertFailure.loginRequired.userMessage)
                        NavigationLink { LoginScreen(account: model.account, purpose: .priceAlert) } label: {
                            Text("Mit E-Mail anmelden")
                        }
                        .accessibilityIdentifier("alerts.login")
                    }
                } else {
                    if let message = alerts.message {
                        Section {
                            Text(message)
                                .foregroundStyle(AppColors.accent)
                                .accessibilityIdentifier("alerts.message")
                            if alerts.showsPlusLink {
                                NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                                    .accessibilityIdentifier("alerts.plus")
                            }
                        }
                    }
                    if alerts.alerts.isEmpty {
                        if alerts.isLoading || !alerts.hasLoaded {
                            if alerts.message == nil { ProgressView("Alarme werden geladen …") }
                        } else {
                            VStack(alignment: .leading, spacing: 6) {
                                Label("Noch keine Preisalarme", systemImage: "bell")
                                    .font(.headline)
                                Text("Öffne ein Produkt und tippe auf „Preisalarm“. Korblo meldet sich, wenn der Preis sinkt.")
                                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                            }
                            .accessibilityElement(children: .combine)
                            .accessibilityIdentifier("alerts.empty")
                        }
                    } else {
                        KorbloSection("Deine Preisalarme") {
                            ForEach(alerts.alerts) { alert in
                                PriceAlertRow(alert: alert, reference: reference(for: alert),
                                              product: model.product(forAlert: alert),
                                              open: { model.selectedProduct = $0 },
                                              delete: { pendingDelete = alert })
                                    .swipeActions {
                                        Button("Löschen", role: .destructive) { pendingDelete = alert }
                                    }
                            }
                        }
                    }
                    Section {
                        Text("Korblo prüft beim Anlegen und danach einmal am Tag die beobachteten Preise in ganz Deutschland. \(PriceAlertText.observationNote) Kostenlos sind 3 Preisalarme, mit Korblo Plus unbegrenzt.")
                            .font(.footnote)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                }
            }
            .listRowBackground(AppColors.card)
        }
        .korbloScreen()
        .navigationTitle("Alarme")
        .accessibilityIdentifier("alerts.screen")
        .refreshable { await alerts.load() }
        .task(id: model.account.user?.id) {
            guard model.account.user != nil else { return }
            await alerts.load()
            await alerts.markUnreadAsSeen()
        }
        .alert("Preisalarm löschen?", isPresented: Binding(get: { pendingDelete != nil },
                                                          set: { if !$0 { pendingDelete = nil } })) {
            Button("Löschen", role: .destructive) {
                guard let alert = pendingDelete else { return }
                pendingDelete = nil
                Task { await alerts.delete(alert) }
            }
            Button("Abbrechen", role: .cancel) { pendingDelete = nil }
        } message: {
            Text(pendingDelete.map { "Korblo meldet sich dann nicht mehr zu \($0.itemName)." } ?? "")
        }
    }

    /// Bezugsmenge eines Basics („250 g“), wenn der Typ geladen ist.
    private func reference(for alert: PriceAlert) -> String? {
        guard alert.isBasic else { return nil }
        return model.basicProducts[alert.itemID]?.packageSize
    }
}

private struct PriceAlertRow: View {
    let alert: PriceAlert
    let reference: String?
    let product: GroceryProduct?
    let open: (GroceryProduct) -> Void
    let delete: () -> Void

    private var key: String { alert.id.uuidString.lowercased() }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(alert.itemName)
                    .font(.headline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if alert.unread {
                    Text("Neu")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(AppColors.action, in: Capsule())
                        .accessibilityLabel("Neuer Treffer")
                }
            }
            if let condition = PriceAlertText.condition(alert) {
                Text((alert.maxPrice == nil ? "Melden: " : "Wunschpreis: ") + condition)
                    .font(.subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            PriceAlertBestPriceRow(alert: alert, reference: reference)
            if alert.hasMatch {
                PriceAlertMatchRow(alert: alert)
            }
            if alert.paused {
                PriceAlertPausedHint()
            }
            HStack(spacing: 16) {
                if let product {
                    Button { open(product) } label: {
                        Label("Produkt ansehen", systemImage: "chevron.right.circle")
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.borderless)
                    .accessibilityIdentifier("alerts.open.\(key)")
                }
                Spacer(minLength: 0)
                Button(role: .destructive, action: delete) {
                    Label("Löschen", systemImage: "trash")
                        .foregroundStyle(AppColors.accent)
                        .frame(minHeight: 44)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Preisalarm für \(alert.itemName) löschen")
                .accessibilityIdentifier("alerts.delete.\(key)")
            }
            .font(.subheadline)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("alerts.row.\(key)")
    }
}
