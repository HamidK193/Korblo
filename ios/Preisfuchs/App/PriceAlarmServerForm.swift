import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Inhalt von „Preisalarm“ am Produkt, wenn man angemeldet ist: Alarm im Konto (docs/PREISALARME.md),
/// auch für Basics. Abgemeldet zeigt `PriceAlarmSection` weiter den Gerätealarm.
struct PriceAlarmServerForm: View {
    let model: PriceListModel
    let product: GroceryProduct
    @State private var usesMaxPrice = false
    @State private var maxPriceText = ""
    @State private var preparedFor: UUID?
    @State private var confirmsDelete = false
    @FocusState private var maxPriceFocused: Bool

    private var alerts: PriceAlertsModel { model.priceAlerts }
    private var alert: PriceAlert? { alerts.alert(forItemID: product.id) }
    /// Basics vergleichen je Bezugsmenge („ab 1,59 € je 250 g“).
    private var reference: String? { BasicProduct.isBasic(product) ? product.packageSize : nil }
    /// Günstigste geladene Beobachtung (heute); der Server rechnet deutschlandweit selbst nach.
    private var todayBest: PriceObservation? { product.comparisonPrices().first }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let alert {
                stateRows(alert)
                editRows(alert)
                Button(role: .destructive) { confirmsDelete = true } label: {
                    Text("Preisalarm löschen").foregroundStyle(AppColors.accent)
                }
                .disabled(alerts.isWorking)
                .accessibilityIdentifier("product.alarm.delete")
            } else if alerts.isLoading && !alerts.hasLoaded {
                ProgressView("Alarme werden geladen …")
            } else {
                createRows
            }
            if alerts.isWorking { ProgressView() }
            if let message = alerts.message {
                Text(message)
                    .font(.footnote)
                    .foregroundStyle(AppColors.accent)
                    .accessibilityIdentifier("product.alarm.message")
                if alerts.showsPlusLink {
                    NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                        .accessibilityIdentifier("product.alarm.plus")
                }
            }
            Text("Der Alarm liegt in deinem Konto. Korblo prüft beim Anlegen und danach einmal am Tag die beobachteten Preise in ganz Deutschland. \(PriceAlertText.observationNote) Kostenlos sind 3 Preisalarme, mit Korblo Plus unbegrenzt.")
                .font(.caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .onAppear { prepareFields() }
        .onChange(of: alert?.id) { prepareFields() }
        .alert("Preisalarm löschen?", isPresented: $confirmsDelete) {
            Button("Löschen", role: .destructive) {
                guard let alert else { return }
                Task { await alerts.delete(alert) }
            }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Korblo meldet sich dann nicht mehr zu diesem Produkt.")
        }
    }

    // MARK: Abschnitte

    @ViewBuilder
    private var createRows: some View {
        if todayBest != nil {
            Toggle("Eigenen Wunschpreis angeben", isOn: $usesMaxPrice.animation())
                .accessibilityIdentifier("product.alarm.useTarget")
        }
        if usesMaxPrice || todayBest == nil {
            maxPriceField
            Text(todayBest == nil
                 ? "Für dieses Produkt gibt es noch keinen beobachteten Preis. Gib einen Wunschpreis an."
                 : "Korblo meldet sich, sobald irgendwo ein Preis höchstens so hoch beobachtet wird.")
                .font(.caption).foregroundStyle(AppColors.inkSecondary)
        } else {
            Label(PriceAlertText.defaultOption(todayBest: todayBest?.price, reference: reference),
                  systemImage: "arrow.down.circle")
                .font(.subheadline)
                .accessibilityIdentifier("product.alarm.defaultOption")
        }
        Button {
            let text: String? = usesMaxPrice || todayBest == nil ? maxPriceText : nil
            maxPriceFocused = false
            Task { await alerts.create(product: product, maxPriceText: text) }
        } label: {
            Text("Preisalarm speichern")
        }
        .buttonStyle(.borderedProminent)
        .tint(AppColors.action)
        .disabled(alerts.isWorking || ((usesMaxPrice || todayBest == nil) && maxPriceText.isEmpty))
        .accessibilityIdentifier("product.alarm.save")
    }

    @ViewBuilder
    private func stateRows(_ alert: PriceAlert) -> some View {
        if let condition = PriceAlertText.condition(alert) {
            Text(conditionTitle(alert) + condition)
                .font(.subheadline.weight(.semibold))
                .accessibilityIdentifier("product.alarm.condition")
        }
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
            Toggle("Eigenen Wunschpreis angeben", isOn: $usesMaxPrice.animation())
                .accessibilityIdentifier("product.alarm.useTarget")
        }
        if usesMaxPrice || alert.baselinePrice == nil {
            maxPriceField
        } else if let baseline = alert.baselinePrice {
            Text("Ohne Wunschpreis meldet sich Korblo bei einem Preis unter \(PriceAlertText.euro(baseline)) (Bestpreis beim Anlegen).")
                .font(.caption).foregroundStyle(AppColors.inkSecondary)
        }
        Button("Wunschpreis speichern") {
            maxPriceFocused = false
            let text: String? = usesMaxPrice || alert.baselinePrice == nil ? maxPriceText : nil
            Task { await alerts.updateMaxPrice(alert, maxPriceText: text) }
        }
        .buttonStyle(.bordered)
        .disabled(alerts.isWorking || !hasChanges(alert))
        .accessibilityIdentifier("product.alarm.update")
    }

    private var maxPriceField: some View {
        TextField("Wunschpreis, z. B. 1,49", text: $maxPriceText)
            .keyboardType(.decimalPad)
            .textFieldStyle(.roundedBorder)
            .focused($maxPriceFocused)
            .accessibilityLabel("Wunschpreis in Euro")
            .accessibilityIdentifier("product.alarm.target")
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

    private func conditionTitle(_ alert: PriceAlert) -> String {
        alert.maxPrice == nil ? "Melden bei einem Preis " : "Wunschpreis: "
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

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            if let best = alert.bestPrice {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Heutiger Bestpreis")
                        .font(.caption).foregroundStyle(AppColors.inkSecondary)
                    Text(PriceAlertText.priceAt(PriceAlertText.fromPrice(best, reference: reference), retailer: alert.bestRetailer))
                        .font(.subheadline.weight(.semibold))
                }
                Spacer(minLength: 0)
                if let date = alert.bestObservedAt { ObservedDate(date: date) }
            } else {
                Text("Gerade kein aktueller Preis beobachtet")
                    .font(.subheadline).foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("alert.bestPrice")
    }
}

/// Treffer hervorgehoben: Preis, Markt, Datum der Beobachtung.
struct PriceAlertMatchRow: View {
    let alert: PriceAlert

    var body: some View {
        if let price = alert.matchPrice {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "bell.badge.fill")
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(alert.unread ? "Neuer Treffer" : "Treffer")
                        .font(.caption.weight(.bold))
                    Text(PriceAlertText.priceAt(PriceAlertText.euro(price), retailer: alert.matchRetailer))
                        .font(.headline)
                }
                Spacer(minLength: 0)
                if let date = alert.matchObservedAt { ObservedDate(date: date) }
            }
            .foregroundStyle(AppColors.savings)
            .padding(10)
            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 10))
            .accessibilityElement(children: .combine)
            .accessibilityLabel(PriceAlertText.matchSummary(alert) ?? "Treffer")
            .accessibilityIdentifier("alert.match")
        }
    }
}

/// Ohne Plus werden nur die 3 ältesten Alarme geprüft.
struct PriceAlertPausedHint: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("Pausiert", systemImage: "pause.circle")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(AppColors.warning)
            Text("Kostenlos werden die 3 ältesten Preisalarme geprüft. Mit Korblo Plus laufen alle.")
                .font(.footnote).foregroundStyle(AppColors.inkSecondary)
            NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                .accessibilityIdentifier("alert.paused.plus")
        }
        .accessibilityIdentifier("alert.paused")
    }
}
