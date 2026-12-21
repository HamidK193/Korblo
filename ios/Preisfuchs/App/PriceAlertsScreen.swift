import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Mitteilungen“ im Profil: alle Preisalarme des Kontos mit heutigem Bestpreis und Treffern.
/// Beim Öffnen werden neue Treffer als gesehen markiert (docs/PREISALARME.md).
/// Aussehen wie mobile/src/app/benachrichtigungen.tsx: Karten, ungelesene leicht getönt mit Punkt.
struct PriceAlertsScreen: View {
    let model: PriceListModel
    @Environment(\.appLanguage) private var language

    private var alerts: PriceAlertsModel { model.priceAlerts }

    var body: some View {
        ProfilePage(spacing: Metrics.Space.three) {
            if !alerts.isAvailable {
                KorbloEmptyState("Keine Mitteilungen", text: PriceAlertFailure.unavailable.userMessage,
                                 systemImage: "bell.slash")
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("alerts.unavailable")
            } else if model.account.user == nil {
                signedOut
            } else {
                signedIn
            }
        }
        .navigationTitle("Mitteilungen")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("alerts.screen")
        .refreshable { await alerts.load() }
        .task(id: model.account.user?.id) {
            guard model.account.user != nil else { return }
            await alerts.load()
            await alerts.markUnreadAsSeen()
        }
        .undoBar(undoOffer)
    }

    /// Löschen ohne Rückfrage, danach etwa 5 Sekunden „Rückgängig“ (Festlegung 13.12.2026). Die Zeit läuft im
    /// Modell; erst danach löscht es auf dem Server.
    private var undoOffer: Binding<UndoOffer?> {
        let alerts = alerts
        return Binding(get: {
            alerts.pendingRemoval.map { alert in
                UndoOffer(id: alert.id,
                          message: language.text("Preisalarm für %@ gelöscht", fallback: "Preisalarm für %@ gelöscht", alert.itemName),
                          undoLabel: language.restoreAlarmLabel(alert.itemName)) { alerts.undoDelete() }
            }
        }, set: { _ in })
    }

    // MARK: Ohne Konto

    private var signedOut: some View {
        KorbloEmptyState("Preisalarme", text: PriceAlertFailure.loginRequired.userMessage, systemImage: "bell") {
            NavigationLink { LoginScreen(account: model.account, purpose: .priceAlert) } label: {
                Text("Anmelden")
            }
            .buttonStyle(.korbloPrimaryCompact)
            .accessibilityIdentifier("alerts.login")
        }
    }

    // MARK: Mit Konto

    @ViewBuilder
    private var signedIn: some View {
        if let message = alerts.message {
            messageCard(message)
        }
        if alerts.alerts.isEmpty {
            if alerts.isLoading || !alerts.hasLoaded {
                if alerts.message == nil {
                    ProgressView("Alarme werden geladen …")
                        .tint(AppColors.inkSecondary)
                        .foregroundStyle(AppColors.inkSecondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, Metrics.Inset.empty)
                }
            } else {
                KorbloEmptyState("Noch keine Preisalarme",
                                 text: "Öffne ein Produkt und tippe auf „Preisalarm“. Korblo meldet sich, wenn der Preis sinkt.",
                                 systemImage: "bell")
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("alerts.empty")
            }
        } else {
            listHeader
            ForEach(alerts.alerts) { alert in
                PriceAlertRow(alert: alert, reference: reference(for: alert),
                              product: model.product(forAlert: alert),
                              open: { model.selectedProduct = $0 },
                              delete: { alerts.deleteWithUndo(alert) })
            }
        }
        Text("Korblo prüft beim Anlegen und danach einmal am Tag die beobachteten Preise in ganz Deutschland. \(language.text(PriceAlertText.observationNote)) Kostenlos sind 3 Preisalarme, mit Korblo Plus unbegrenzt.")
            .korbloText(12, relativeTo: .caption)
            .lineSpacing(2)
            .foregroundStyle(AppColors.inkSecondary)
            .padding(.horizontal, Metrics.Space.one)
    }

    private func messageCard(_ message: String) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text(LocalizedStringKey(message))
                .korbloText(14, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.accent)
                .accessibilityIdentifier("alerts.message")
            if alerts.showsPlusLink {
                NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("alerts.plus")
            }
            // Erstes Laden gescheitert: ohne Knopf bliebe nur das Ziehen zum Aktualisieren.
            if !alerts.hasLoaded && !alerts.isLoading {
                Button("Erneut laden") { Task { await alerts.load() } }
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("alerts.retry")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloCard()
    }

    /// Überschrift der Alarme; rechts, wie viele einen neuen Treffer haben.
    private var listHeader: some View {
        let newCount = alerts.alerts.filter(\.unread).count
        return HStack(alignment: .center, spacing: Metrics.Space.two) {
            Kicker("Deine Preisalarme")
            Spacer(minLength: Metrics.Space.two)
            if newCount > 0 {
                KorbloPill(newCount == 1 ? language.text("1 neuer Treffer")
                           : language.text("%lld neue Treffer", fallback: "%lld neue Treffer", newCount), tone: .action)
            }
        }
        .padding(.horizontal, Metrics.Space.one)
    }

    /// Bezugsmenge eines Basics („250 g“), wenn der Typ geladen ist.
    private func reference(for alert: PriceAlert) -> String? {
        guard alert.isBasic else { return nil }
        return model.basicProducts[alert.itemID]?.packageSize
    }
}

/// Ein Preisalarm als Karte: Name und Bedingung, heutiger Bestpreis, Treffer, darunter „Produkt ansehen“ und Löschen.
private struct PriceAlertRow: View {
    let alert: PriceAlert
    let reference: String?
    let product: GroceryProduct?
    let open: (GroceryProduct) -> Void
    let delete: () -> Void
    @Environment(\.appLanguage) private var language

    private var key: String { alert.id.uuidString.lowercased() }
    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous) }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            header
            PriceAlertBestPriceRow(alert: alert, reference: reference)
            if alert.hasMatch {
                PriceAlertMatchRow(alert: alert)
            }
            if alert.paused {
                PriceAlertPausedHint()
            }
            actions
        }
        .padding(Metrics.Inset.card)
        .background(alert.unread ? AppColors.unread : AppColors.card, in: shape)
        .overlay {
            shape.strokeBorder(AppColors.border, lineWidth: 1).allowsHitTesting(false)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("alerts.row.\(key)")
    }

    private var header: some View {
        HStack(alignment: .top, spacing: Metrics.Space.three) {
            TintedIcon(systemImage: alert.hasMatch ? "bell.badge.fill" : "bell.fill",
                       tint: alert.hasMatch ? AppColors.tintGreen : AppColors.tintRed)
            VStack(alignment: .leading, spacing: 2) {
                Text(alert.itemName)
                    .korbloText(16, .bold, relativeTo: .headline)
                    .foregroundStyle(AppColors.ink)
                if let condition = language.alarmCondition(alert) {
                    let format = alert.maxPrice == nil ? "Melden: %@" : "Wunschpreis: %@"
                    Text(language.text(format, fallback: format, condition))
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if alert.unread {
                Circle()
                    .fill(AppColors.accent)
                    .frame(width: 8, height: 8)
                    .padding(.top, 6)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("Neuer Treffer")
            }
        }
    }

    private var actions: some View {
        HStack(spacing: Metrics.Space.two) {
            if let product {
                Button { open(product) } label: {
                    Text("Produkt ansehen")
                }
                .buttonStyle(.korbloSecondaryCompact)
                .accessibilityIdentifier("alerts.open.\(key)")
            }
            Spacer(minLength: 0)
            RoundIconButton(systemImage: "trash",
                            label: language.text("Preisalarm für %@ löschen", fallback: "Preisalarm für %@ löschen", alert.itemName),
                            tint: AppColors.danger, background: AppColors.tile, action: delete)
                .accessibilityIdentifier("alerts.delete.\(key)")
        }
    }
}
