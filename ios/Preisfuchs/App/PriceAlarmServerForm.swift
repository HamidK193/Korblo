import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Inhalt von „Preisalarm“ am Produkt, wenn man angemeldet ist: Alarm im Konto (docs/PREISALARME.md),
/// auch für Basics. Abgemeldet zeigt `PriceAlarmSection` weiter den Gerätealarm.
struct PriceAlarmServerForm: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.appLanguage) private var language
    @State private var usesMaxPrice = false
    @State private var maxPriceText = ""
    @State private var preparedFor: UUID?
    @FocusState private var maxPriceFocused: Bool

    private var alerts: PriceAlertsModel { model.priceAlerts }
    private var alert: PriceAlert? { alerts.alert(forItemID: product.id) }
    /// Gerade gelöschter Alarm dieses Produkts, solange „Rückgängig“ geht.
    private var removedHere: PriceAlert? {
        alerts.pendingRemoval.flatMap { $0.itemID == PriceAlertDraft.normalizedItemID(product.id) ? $0 : nil }
    }
    /// Basics vergleichen je Bezugsmenge („ab 1,59 € je 250 g“).
    private var reference: String? { BasicProduct.isBasic(product) ? product.packageSize : nil }
    /// Günstigste geladene Beobachtung (heute); der Server rechnet deutschlandweit selbst nach.
    private var todayBest: PriceObservation? { product.comparisonPrices().first }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if let alert {
                stateRows(alert)
                editRows(alert)
                // Ohne Rückfrage; danach etwa 5 Sekunden „Rückgängig“ (Festlegung 13.12.2026).
                Button(role: .destructive) { alerts.deleteWithUndo(alert) } label: {
                    Text("Preisalarm löschen")
                        .korbloText(.label)
                        .foregroundStyle(AppColors.danger)
                        .frame(minHeight: Metrics.touch, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(alerts.isWorking)
                .accessibilityIdentifier("product.alarm.delete")
            } else if alerts.isLoading && !alerts.hasLoaded {
                ProgressView("Alarme werden geladen …")
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
                    .tint(AppColors.accent)
            } else {
                if let removedHere {
                    InlineUndoRow(message: language.text(Wording.alertDeletedHere), undoLabel: language.restoreAlarmLabel(removedHere.itemName),
                                  identifier: "product.alarm.undo") { alerts.undoDelete() }
                }
                createRows
            }
            if alerts.isWorking { ProgressView().tint(AppColors.accent) }
            messageRows
            note("Korblo prüft beobachtete Preise beim Speichern und danach täglich in ganz Deutschland. Drei Alarme sind kostenlos, mit Korblo Plus sind es unbegrenzt viele.")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear { prepareFields() }
        .onChange(of: alert?.id) { prepareFields() }
    }

    // MARK: Abschnitte

    @ViewBuilder
    private var messageRows: some View {
        if let message = alerts.message {
            Text(LocalizedStringKey(message))
                .korbloText(.body)
                .foregroundStyle(AppColors.danger)
                .accessibilityIdentifier("product.alarm.message")
            if alerts.showsPlusLink {
                NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("product.alarm.plus")
            }
        }
    }

    @ViewBuilder
    private var createRows: some View {
        if todayBest != nil {
            targetToggle
        }
        if usesMaxPrice || todayBest == nil {
            maxPriceField
            note(todayBest == nil
                 ? "Für diesen Artikel fehlt ein Preis. Gib einen Wunschpreis an."
                 : "Der Alarm meldet Preise bis zu deinem Wunschpreis.")
        } else if let todayBest {
            Label("Melden, wenn es günstiger wird als heute (\(language.alarmFromPrice(todayBest.price, reference: reference)))",
                  systemImage: "arrow.down.circle")
                .korbloText(.body)
                .foregroundStyle(AppColors.ink)
                .accessibilityIdentifier("product.alarm.defaultOption")
        }
        Button {
            let text: String? = usesMaxPrice || todayBest == nil ? maxPriceText : nil
            maxPriceFocused = false
            Task { await alerts.create(product: product, maxPriceText: text) }
        } label: {
            Text("Preisalarm speichern")
        }
        .buttonStyle(.korbloPrimary)
        .disabled(alerts.isWorking || ((usesMaxPrice || todayBest == nil) && maxPriceText.isEmpty))
        .accessibilityIdentifier("product.alarm.save")
    }

    @ViewBuilder
    private func stateRows(_ alert: PriceAlert) -> some View {
        PriceAlertBestPriceRow(alert: alert, reference: reference)
        if alert.hasMatch {
            PriceAlertMatchRow(alert: alert)
        }
        if alert.paused {
            PriceAlertPausedHint()
        }
    }

    @ViewBuilder
    private func editRows(_ alert: PriceAlert) -> some View {
        if alert.baselinePrice != nil {
            targetToggle
        }
        if usesMaxPrice || alert.baselinePrice == nil {
            maxPriceField
        } else if alert.maxPrice != nil, let baseline = alert.baselinePrice {
            note("Alarm bei einem Preis unter \(PriceAlertText.euro(baseline)).")
        }
        Button("Wunschpreis speichern") {
            maxPriceFocused = false
            let text: String? = usesMaxPrice || alert.baselinePrice == nil ? maxPriceText : nil
            Task { await alerts.updateMaxPrice(alert, maxPriceText: text) }
        }
        .buttonStyle(.korbloSecondary)
        .disabled(alerts.isWorking || !hasChanges(alert))
        .accessibilityIdentifier("product.alarm.update")
    }

    private var targetToggle: some View {
        Toggle("Eigenen Wunschpreis angeben", isOn: $usesMaxPrice.animation())
            .korbloText(.body)
            .foregroundStyle(AppColors.ink)
            .tint(AppColors.action)
            .frame(minHeight: Metrics.touch)
            .accessibilityIdentifier("product.alarm.useTarget")
    }

    private var maxPriceField: some View {
        TextField("Wunschpreis, z. B. 1,49", text: $maxPriceText)
            .keyboardType(.decimalPad)
            .focused($maxPriceFocused)
            .accessibilityLabel("Wunschpreis in Euro")
            .accessibilityIdentifier("product.alarm.target")
            .productField { maxPriceFocused = true }
    }

    private func note(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .korbloText(.body)
            .foregroundStyle(AppColors.inkSecondary)
    }

    // MARK: Zustand

    private func prepareFields() {
        guard preparedFor != alert?.id || alert == nil else { return }
        preparedFor = alert?.id
        if let maxPrice = alert?.maxPrice {
            usesMaxPrice = true
            maxPriceText = PriceAlertText.inputText(maxPrice)
        } else if alert != nil {
            usesMaxPrice = false
            maxPriceText = ""
        }
    }

    private func hasChanges(_ alert: PriceAlert) -> Bool {
        let wantsMaxPrice = usesMaxPrice || alert.baselinePrice == nil
        guard wantsMaxPrice else { return alert.maxPrice != nil }
        guard let parsed = PriceAlertText.parseMaxPrice(maxPriceText) else { return !maxPriceText.isEmpty }
        return parsed != alert.maxPrice
    }
}

/// Heutiger Bestpreis eines Alarms mit Datum der Beobachtung (klein, rechts).
struct PriceAlertBestPriceRow: View {
    let alert: PriceAlert
    let reference: String?
    @Environment(\.appLanguage) private var language

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            if let best = alert.bestPrice {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Heutiger Bestpreis")
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                    Text(language.alarmPriceAt(language.alarmFromPrice(best, reference: reference), retailer: alert.bestRetailer))
                        .korbloText(.label)
                        .foregroundStyle(AppColors.ink)
                }
                Spacer(minLength: 0)
                if let date = alert.bestObservedAt { ObservedDate(date: date) }
            } else {
                Text("Gerade kein aktueller Preis beobachtet")
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("alert.bestPrice")
    }
}

/// Treffer hervorgehoben in Minze: Preis, Markt, Datum der Beobachtung.
struct PriceAlertMatchRow: View {
    let alert: PriceAlert
    @Environment(\.appLanguage) private var language

    var body: some View {
        if let price = alert.matchPrice {
            let amount = language.alarmPriceAt(PriceAlertText.euro(price), retailer: alert.matchRetailer)
            HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
                Image(systemName: "bell.badge.fill")
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(LocalizedStringKey(alert.unread ? "Neuer Treffer" : "Treffer"))
                        .korbloText(.label)
                    Text(amount)
                        .korbloText(16, .heavy, relativeTo: .headline)
                }
                Spacer(minLength: 0)
                if let date = alert.matchObservedAt { ObservedDate(date: date) }
            }
            .foregroundStyle(AppColors.savings)
            .padding(Metrics.Inset.compact)
            .background(AppColors.savingsSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityElement(children: .combine)
            .accessibilityLabel(alert.matchObservedAt.map { Text("Treffer: \(amount), Stand \(PriceFormatting.date($0))") }
                                ?? Text("Treffer: \(amount)"))
            .accessibilityIdentifier("alert.match")
        }
    }
}

/// Ohne Plus werden nur die 3 ältesten Alarme geprüft.
struct PriceAlertPausedHint: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("Pausiert", systemImage: "pause.circle")
                .korbloText(.label)
                .foregroundStyle(AppColors.warning)
            Text("Kostenlos werden die 3 ältesten Preisalarme geprüft. Mit Korblo Plus laufen alle.")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
            NavigationLink { PlusScreen() } label: {
                Text("Korblo Plus ansehen")
                    .underline()
                    .korbloText(.label)
                    .foregroundStyle(AppColors.accent)
                    .frame(minHeight: Metrics.touch, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("alert.paused.plus")
        }
        .accessibilityIdentifier("alert.paused")
    }
}
