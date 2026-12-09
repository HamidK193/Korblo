import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Preisalarm“ am Produkt (Katalogartikel und Basics), Server-Alarme im Konto (docs/PREISALARME.md).
struct PriceAlertButton: View {
    let model: PriceListModel
    let product: GroceryProduct
    @State private var showsSheet = false

    private var alert: PriceAlert? { model.priceAlerts.alert(forItemID: product.id) }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                model.priceAlerts.clearMessage()
                showsSheet = true
            } label: {
                Label(alert == nil ? "Preisalarm" : "Preisalarm ändern",
                      systemImage: alert?.hasMatch == true ? "bell.badge.fill" : (alert == nil ? "bell" : "bell.fill"))
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            }
            .buttonStyle(.bordered)
            .tint(AppColors.accent)
            .accessibilityHint(alert == nil ? "Meldet sich, wenn der Preis sinkt" : "Zeigt und ändert deinen Preisalarm")
            .accessibilityIdentifier("product.alert.open")
            if let alert {
                PriceAlertStatusLine(alert: alert)
            }
        }
        .sheet(isPresented: $showsSheet) {
            PriceAlertSheet(model: model, product: product)
                .presentationDragIndicator(.visible)
        }
    }
}

/// Kurzer Stand unter dem Knopf: Treffer oder Bedingung.
private struct PriceAlertStatusLine: View {
    let alert: PriceAlert

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            if let price = alert.matchPrice {
                Label("Treffer: " + PriceAlertText.priceAt(PriceAlertText.euro(price), retailer: alert.matchRetailer),
                      systemImage: "bell.badge.fill")
                    .foregroundStyle(AppColors.savings)
            } else if alert.paused {
                Label("Alarm pausiert", systemImage: "pause.circle")
                    .foregroundStyle(AppColors.warning)
            } else if let condition = PriceAlertText.condition(alert) {
                Label("Alarm aktiv: \(condition)", systemImage: "bell.fill")
                    .foregroundStyle(AppColors.inkSecondary)
            }
            Spacer(minLength: 0)
            if alert.matchPrice != nil, let date = alert.matchObservedAt {
                ObservedDate(date: date)
            }
        }
        .font(.caption.weight(.semibold))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("product.alert.status")
    }
}

struct PriceAlertSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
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
        NavigationStack {
            Form {
                Group {
                    KorbloSection("Produkt") {
                        Text(PriceAlertDraft.itemName(name: product.name, packageSize: product.packageSize))
                            .font(.headline)
                    }
                    if !alerts.isAvailable {
                        Section {
                            Text(PriceAlertFailure.unavailable.userMessage)
                                .accessibilityIdentifier("alert.unavailable")
                        }
                    } else if model.account.user == nil {
                        loginSection
                    } else if let alert {
                        stateSection(alert)
                        editSection(alert)
                        Section {
                            Button(role: .destructive) { confirmsDelete = true } label: {
                                Text("Preisalarm löschen").foregroundStyle(AppColors.accent)
                            }
                            .disabled(alerts.isWorking)
                            .accessibilityIdentifier("alert.delete")
                        }
                    } else if alerts.isLoading && !alerts.hasLoaded {
                        Section { ProgressView("Alarme werden geladen …") }
                    } else {
                        createSection
                    }
                    if let message = alerts.message {
                        messageSection(message)
                    }
                    Section {
                        Text("Korblo prüft beim Anlegen und danach einmal am Tag die beobachteten Preise in ganz Deutschland. \(PriceAlertText.observationNote) Kostenlos sind 3 Preisalarme, mit Korblo Plus unbegrenzt.")
                            .font(.footnote)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .listRowBackground(AppColors.card)
            }
            .korbloScreen()
            .navigationTitle("Preisalarm")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                        .accessibilityIdentifier("alert.close")
                }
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
        .accessibilityIdentifier("alert.sheet")
    }

    // MARK: Abschnitte

    private var loginSection: some View {
        KorbloSection("Anmeldung") {
            Text(PriceAlertFailure.loginRequired.userMessage)
            NavigationLink { LoginScreen(account: model.account, purpose: .priceAlert) } label: {
                Text("Mit E-Mail anmelden")
            }
            .accessibilityIdentifier("alert.login")
        }
    }

    private var createSection: some View {
        KorbloSection("Neuer Preisalarm") {
            if todayBest != nil {
                Toggle("Eigenen Wunschpreis angeben", isOn: $usesMaxPrice.animation())
                    .accessibilityIdentifier("alert.useMaxPrice")
            }
            if usesMaxPrice || todayBest == nil {
                maxPriceField
                Text("Korblo meldet sich, sobald irgendwo ein Preis höchstens so hoch beobachtet wird.")
                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
            } else {
                Label(PriceAlertText.defaultOption(todayBest: todayBest?.price, reference: reference),
                      systemImage: "arrow.down.circle")
                    .accessibilityIdentifier("alert.defaultOption")
            }
            if todayBest == nil {
                Text("Für dieses Produkt gibt es noch keinen beobachteten Preis. Gib einen Wunschpreis an.")
                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
            }
            Button {
                let text: String? = usesMaxPrice || todayBest == nil ? maxPriceText : nil
                maxPriceFocused = false
                Task { await alerts.create(product: product, maxPriceText: text) }
            } label: {
                Label("Preisalarm anlegen", systemImage: "bell.badge")
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .disabled(alerts.isWorking || ((usesMaxPrice || todayBest == nil) && maxPriceText.isEmpty))
            .accessibilityIdentifier("alert.create")
            if alerts.isWorking { ProgressView() }
        }
    }

    private func stateSection(_ alert: PriceAlert) -> some View {
        KorbloSection("Dein Preisalarm") {
            if let condition = PriceAlertText.condition(alert) {
                LabeledContent(conditionTitle(alert), value: condition)
                    .accessibilityIdentifier("alert.condition")
            }
            PriceAlertBestPriceRow(alert: alert, reference: reference)
            if alert.hasMatch {
                PriceAlertMatchRow(alert: alert)
            }
            if alert.paused {
                PriceAlertPausedHint()
            }
        }
    }

    private func editSection(_ alert: PriceAlert) -> some View {
        KorbloSection("Wunschpreis ändern") {
            if alert.baselinePrice != nil {
                Toggle("Eigenen Wunschpreis angeben", isOn: $usesMaxPrice.animation())
                    .accessibilityIdentifier("alert.useMaxPrice")
            }
            if usesMaxPrice || alert.baselinePrice == nil {
                maxPriceField
            } else if let baseline = alert.baselinePrice {
                Text("Ohne Wunschpreis meldet sich Korblo bei einem Preis unter \(PriceAlertText.euro(baseline)) (Bestpreis beim Anlegen).")
                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
            }
            Button("Speichern") {
                maxPriceFocused = false
                let text: String? = usesMaxPrice || alert.baselinePrice == nil ? maxPriceText : nil
                Task { await alerts.updateMaxPrice(alert, maxPriceText: text) }
            }
            .disabled(alerts.isWorking || !hasChanges(alert))
            .accessibilityIdentifier("alert.save")
            if alerts.isWorking { ProgressView() }
        }
    }

    private var maxPriceField: some View {
        TextField("Wunschpreis in Euro, z. B. 1,49", text: $maxPriceText)
            .keyboardType(.decimalPad)
            .focused($maxPriceFocused)
            .accessibilityLabel("Wunschpreis in Euro")
            .accessibilityIdentifier("alert.maxPrice")
    }

    private func messageSection(_ message: String) -> some View {
        Section {
            Text(message)
                .foregroundStyle(AppColors.accent)
                .accessibilityIdentifier("alert.message")
            if alerts.showsPlusLink {
                NavigationLink { PlusScreen() } label: { Text("Korblo Plus ansehen") }
                    .accessibilityIdentifier("alert.plus")
            }
        }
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
        alert.maxPrice == nil ? "Melden bei" : "Wunschpreis"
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
