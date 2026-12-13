import Foundation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Preisalarm“ der Produktseite: aufklappbare Karte. Angemeldet liegt der Alarm im Konto
/// (`PriceAlarmServerForm`), sonst und im Demo-Modus auf diesem Gerät.
struct PriceAlarmSection: View {
    let model: PriceListModel
    let product: GroceryProduct
    @State private var isExpanded = false
    @State private var target = ""
    @State private var requestingNotifications = false
    /// Gerade gelöschter Gerätealarm, solange „Rückgängig“ geht.
    @State private var removedAlarm: PriceAlarm?
    @FocusState private var targetFocused: Bool

    private var store: PriceAlarmStore { model.priceAlarms }
    private var alarm: PriceAlarm? { store.alarms[product.id] }
    private var serverAlert: PriceAlert? {
        model.usesServerAlarms ? model.priceAlerts.alert(forItemID: product.id) : nil
    }
    private var match: PriceObservation? { model.alarmMatch(for: product) }

    private var hasAlarm: Bool {
        model.usesServerAlarms ? serverAlert != nil : alarm != nil
    }

    /// Titel der Karte je Stand, wie auf der Android-Produktseite.
    private var title: String {
        if let serverAlert {
            if serverAlert.paused { return "Preisalarm pausiert" }
            return serverAlert.hasMatch ? "Preisalarm: Treffer" : "Preisalarm aktiv"
        }
        guard hasAlarm else { return "Preisalarm setzen" }
        return match == nil ? "Preisalarm aktiv" : "Preisalarm: Treffer"
    }

    private var subtitle: String {
        if let serverAlert {
            guard let condition = PriceAlertText.condition(serverAlert) else { return "Alarm in deinem Konto" }
            return (serverAlert.maxPrice == nil ? "Melden bei einem Preis " : "Wunschpreis: ") + condition
        }
        if let alarm { return "Zielpreis: höchstens \(PriceFormatting.euro(alarm.targetPrice))" }
        return "Wir melden uns, wenn der Preis fällt."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ProductDisclosureHeader(title: title, subtitle: subtitle, systemImage: hasAlarm ? "bell.fill" : "bell",
                                    identifier: "product.alarm.section", isExpanded: $isExpanded)
            if let match {
                PriceAlarmBadge(observation: match)
                    .padding(.horizontal, Metrics.Inset.card)
                    .padding(.bottom, Metrics.Space.three)
            }
            if isExpanded {
                expandedContent
                    .padding(.horizontal, Metrics.Inset.card)
                    .padding(.bottom, Metrics.Inset.card)
            }
        }
        .productPageCard()
        .onAppear {
            if let alarm {
                target = PriceFormatting.amountInput(alarm.targetPrice)
            }
        }
    }

    /// Angemeldet: Alarm im Konto (Server ist maßgeblich). Abgemeldet und im Demo-Modus: Gerätealarm.
    @ViewBuilder
    private var expandedContent: some View {
        if model.usesServerAlarms {
            PriceAlarmServerForm(model: model, product: product)
        } else {
            localContent
        }
    }

    private var localContent: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if let removedAlarm, alarm == nil {
                InlineUndoRow(message: Wording.alertDeletedHere, undoLabel: Wording.restoreAlert(product.name),
                              identifier: "product.alarm.undo") {
                    self.removedAlarm = nil
                    store.restore(removedAlarm)
                    target = PriceFormatting.amountInput(removedAlarm.targetPrice)
                    model.checkPriceAlarms()
                }
            }
            targetField
            if let alarm {
                savedAlarm(alarm)
            }
            if let message = store.message {
                Text(message)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .accessibilityIdentifier("product.alarm.message")
            }
            // Mit Anmeldung liegen Alarme im Konto; vorhandene Gerätealarme werden dann einmal übernommen.
            if model.priceAlerts.isAvailable && model.account.isAvailable {
                accountHint
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: removedAlarm) {
            // Zeit um oder Karte zugeklappt: Danach gilt das Löschen.
            guard let current = removedAlarm else { return }
            try? await Task.sleep(for: UndoOffer.duration)
            if removedAlarm == current { removedAlarm = nil }
        }
    }

    private var targetField: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text("Zielpreis pro Packung in Euro")
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
            TextField("Zum Beispiel 1,99", text: $target)
                .keyboardType(.decimalPad)
                .focused($targetFocused)
                .accessibilityLabel("Zielpreis in Euro")
                .accessibilityIdentifier("product.alarm.target")
                .productField { targetFocused = true }
            note("Größer als 0 und kleiner als 200 Euro. Der Alarm wird nur auf diesem Gerät gespeichert und beim Öffnen der App sowie beim Laden der Preise geprüft.")
            Button(alarm == nil ? "Preisalarm speichern" : "Zielpreis speichern") {
                targetFocused = false
                if store.save(productID: product.id, target: target) { model.checkPriceAlarms() }
            }
            .buttonStyle(.korbloPrimary)
            .accessibilityIdentifier("product.alarm.save")
        }
    }

    @ViewBuilder
    private func savedAlarm(_ alarm: PriceAlarm) -> some View {
        Text("Gespeicherter Zielpreis: \(PriceFormatting.euro(alarm.targetPrice))")
            .korbloText(14, .semibold, relativeTo: .subheadline)
            .foregroundStyle(AppColors.ink)
        Toggle("Lokale Mitteilung erlauben", isOn: Binding(
            get: { alarm.notificationsEnabled },
            set: { enabled in
                if enabled {
                    requestingNotifications = true
                    Task {
                        await store.enableNotifications(productID: product.id)
                        requestingNotifications = false
                        model.checkPriceAlarms()
                    }
                } else {
                    store.disableNotifications(productID: product.id)
                }
            }
        ))
        .korbloText(15, relativeTo: .subheadline)
        .foregroundStyle(AppColors.ink)
        .tint(AppColors.action)
        .frame(minHeight: Metrics.touch)
        .disabled(requestingNotifications)
        .accessibilityHint("Fragt erst beim Aktivieren nach der Mitteilungsberechtigung")
        note("Ohne Mitteilungen erscheint der Hinweis in der App. Es gibt keine Prüfung im Hintergrund.")
        // Ohne Rückfrage; danach etwa 5 Sekunden „Rückgängig“ (Festlegung 13.12.2026).
        Button(role: .destructive) {
            removedAlarm = alarm
            store.remove(productID: product.id)
        } label: {
            Text("Preisalarm löschen")
                .korbloText(14, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.danger)
                .frame(minHeight: Metrics.touch, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("product.alarm.delete")
    }

    @ViewBuilder
    private var accountHint: some View {
        note("Mit Anmeldung bleiben deine Preisalarme in deinem Konto und auf allen Geräten erhalten. Korblo prüft sie dann täglich, auch für Basics.")
        NavigationLink { LoginScreen(account: model.account, purpose: .priceAlert) } label: {
            Text("Anmelden")
        }
        .buttonStyle(.korbloSecondary)
        .accessibilityIdentifier("product.alarm.login")
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .korbloText(12, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
    }
}

/// Treffer eines Preisalarms als kleine Zeile (Produktseite, Karten und Zeilen): Preis in Grün, rechts das Datum.
struct PriceAlarmBadge: View {
    let observation: PriceObservation

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            Label("Zielpreis beobachtet: \(PriceFormatting.euro(observation.price))", systemImage: "bell.badge.fill")
                .korbloText(12, .bold, relativeTo: .caption)
                .foregroundStyle(AppColors.savings)
            Spacer(minLength: 0)
            ObservedDate(observation: observation)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Preisalarm: \(PriceFormatting.euro(observation.price)) beobachtet am \(PriceFormatting.date(observation.observedAt)).")
        .accessibilityIdentifier("product.alarm.triggered")
    }
}
