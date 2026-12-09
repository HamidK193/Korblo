import Foundation
import PreisfuchsDomain
import SwiftUI

struct PriceAlarmSection: View {
    let model: PriceListModel
    let product: GroceryProduct
    @State private var isExpanded = false
    @State private var target = ""
    @State private var requestingNotifications = false

    private var store: PriceAlarmStore { model.priceAlarms }
    private var alarm: PriceAlarm? { store.alarms[product.id] }

    var body: some View {
        DisclosureGroup(isExpanded: $isExpanded) {
            // Angemeldet: Alarm im Konto (Server ist maßgeblich). Abgemeldet und im Demo-Modus: Gerätealarm wie bisher.
            if model.usesServerAlarms {
                PriceAlarmServerForm(model: model, product: product)
                    .padding(.top, 8)
            } else {
                localContent
            }
        } label: {
            Label("Preisalarm", systemImage: hasAlarm ? "bell.fill" : "bell")
                .font(.headline)
        }
        .accessibilityIdentifier("product.alarm.section")
        .onAppear {
            if let alarm {
                target = NSDecimalNumber(decimal: alarm.targetPrice).stringValue.replacingOccurrences(of: ".", with: ",")
            }
        }
    }

    private var hasAlarm: Bool {
        model.usesServerAlarms ? model.priceAlerts.alert(forItemID: product.id) != nil : alarm != nil
    }

    private var localContent: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Zielpreis pro Packung in Euro")
                .font(.subheadline)
            TextField("Zum Beispiel 1,99", text: $target)
                .keyboardType(.decimalPad)
                .textFieldStyle(.roundedBorder)
                .accessibilityLabel("Zielpreis in Euro")
                .accessibilityIdentifier("product.alarm.target")
            Text("Größer als 0 und kleiner als 200 Euro. Der Alarm wird nur auf diesem Gerät gespeichert und beim Öffnen der App sowie beim Laden der Preise geprüft.")
                .font(.caption).foregroundStyle(AppColors.inkSecondary)
            Button(alarm == nil ? "Preisalarm speichern" : "Zielpreis speichern") {
                if store.save(productID: product.id, target: target) { model.checkPriceAlarms() }
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .accessibilityIdentifier("product.alarm.save")
            if let alarm {
                Text("Gespeicherter Zielpreis: \(PriceFormatting.euro(alarm.targetPrice))")
                    .font(.subheadline)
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
                .disabled(requestingNotifications)
                .accessibilityHint("Fragt erst beim Aktivieren nach der Mitteilungsberechtigung")
                Text("Ohne Mitteilungen erscheint der Hinweis in der App. Es gibt keine Prüfung im Hintergrund.")
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                Button(role: .destructive) { store.remove(productID: product.id) } label: {
                    Text("Preisalarm löschen").foregroundStyle(AppColors.accent)
                }
                .accessibilityIdentifier("product.alarm.delete")
            }
            if let message = store.message {
                Text(message).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    .accessibilityIdentifier("product.alarm.message")
            }
            // Mit Anmeldung liegen Alarme im Konto; vorhandene Gerätealarme werden dann einmal übernommen.
            if model.priceAlerts.isAvailable && model.account.isAvailable {
                Text("Mit Anmeldung bleiben deine Preisalarme in deinem Konto und auf allen Geräten erhalten. Korblo prüft sie dann täglich, auch für Basics.")
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                NavigationLink { LoginScreen(account: model.account, purpose: .priceAlert) } label: {
                    Text("Mit E-Mail anmelden")
                }
                .accessibilityIdentifier("product.alarm.login")
            }
        }
        .padding(.top, 8)
    }
}

struct PriceAlarmBadge: View {
    let observation: PriceObservation

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Label("Zielpreis beobachtet: \(PriceFormatting.euro(observation.price))", systemImage: "bell.badge.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(AppColors.savings)
            Spacer(minLength: 0)
            ObservedDate(observation: observation)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Preisalarm: \(PriceFormatting.euro(observation.price)) beobachtet am \(PriceFormatting.date(observation.observedAt)).")
        .accessibilityIdentifier("product.alarm.triggered")
    }
}
