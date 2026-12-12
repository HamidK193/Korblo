import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct PriceReportButton: View {
    let model: PriceListModel
    /// Barcode des Artikels, falls bekannt (z. B. Katalogartikel ohne Preis); füllt das Feld vor.
    var gtin: String? = nil
    @State private var showsReport = false

    var body: some View {
        Button { showsReport = true } label: { Label("Preis melden", systemImage: "barcode.viewfinder") }
            .accessibilityIdentifier("report.open")
            .sheet(isPresented: $showsReport) {
                PriceReportSheet(account: model.account, service: model.reportService, gtin: gtin)
                    // Der Knopf-Stil der Produktseite (`.productActionRow`) gilt nicht für das Blatt.
                    .buttonStyle(.automatic)
                    .presentationDragIndicator(.visible)
            }
    }
}

struct PriceReportSheet: View {
    private enum Input: Hashable { case gtin, price }
    let account: AccountModel
    @State private var model: PriceReportModel
    @State private var showsScanner = false
    @FocusState private var focusedInput: Input?
    @Environment(\.dismiss) private var dismiss

    init(account: AccountModel, service: (any PriceReportServicing)?, gtin: String? = nil) {
        self.account = account
        // A fresh draft belongs to this presentation; no catalog state is copied back.
        // The saved postcode (Profil → Standort) starts the store search with nearby stores.
        let draft = PriceReportModel(service: service,
                                     postalCode: UserDefaults.standard.string(forKey: LocationPreference.postalCodeKey))
        if let gtin, gtin.count == 13, gtin.allSatisfy(\.isASCII), gtin.allSatisfy(\.isNumber) {
            draft.gtin = gtin
        }
        _model = State(initialValue: draft)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.Space.five) {
                    if let input = model.submittedPayload, model.receipt != nil {
                        savedSection(date: savedDate(input.observedOn), price: PriceFormatting.euro(input.price))
                    } else {
                        accountSection
                        barcodeSection
                        storeSection
                        priceSection
                        photoSection
                        if let failure = model.failure {
                            errorCard(failure.userMessage)
                        }
                    }
                }
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.four)
            }
            .scrollDismissesKeyboard(.interactively)
            .disabled(model.isSending)
            .korbloScreen()
            .navigationTitle("Preis melden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() }.disabled(model.isSending) }
                ToolbarItemGroup(placement: .keyboard) { Spacer(); Button("Tastatur schließen") { focusedInput = nil } }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if model.receipt == nil { submitBar }
            }
            .sheet(isPresented: $showsScanner) { BarcodeScannerSheet(gtin: $model.gtin) }
        }
        .tint(AppColors.accent)
        .interactiveDismissDisabled(model.isSending)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    private var submitBar: some View {
        ProductBottomBar {
            Button { Task { await model.submit(account: account) } } label: {
                HStack(spacing: Metrics.Space.two) {
                    if model.isSending { ProgressView().tint(AppColors.inkSecondary) }
                    Text(model.isSending ? "Wird gesendet …" : "Preis als ungeprüft melden")
                }
            }
            .buttonStyle(.korbloPrimary)
            .disabled(!model.canSubmit(account: account))
            .accessibilityIdentifier("report.submit")
        }
    }

    private func savedDate(_ observedOn: String) -> String {
        LocalDate(string: observedOn).map { PriceFormatting.shortDate($0) } ?? observedOn
    }

    private func savedSection(date: String, price: String) -> some View {
        ProductSheetSection("Meldung gespeichert") {
            Label("ungeprüft", systemImage: "clock")
                .korbloText(15, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.warning)
                .accessibilityIdentifier("report.unverified")
            ProductFactRow(title: "Quelle", value: "Nutzermeldung")
            ProductFactRow(title: "Datum", value: date)
            ProductFactRow(title: "Preis", value: price)
            Text("Danke! Deine Meldung wird geprüft und ist noch nicht Teil der Preis-Rangliste.")
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func errorCard(_ message: String) -> some View {
        Text(message)
            .korbloText(14, .semibold, relativeTo: .subheadline)
            .foregroundStyle(AppColors.danger)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Metrics.Inset.row)
            .background(AppColors.dangerSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityIdentifier("report.error")
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .korbloText(13, relativeTo: .footnote)
            .foregroundStyle(AppColors.inkSecondary)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func fieldError(_ text: String) -> some View {
        Text(text)
            .korbloText(13, relativeTo: .footnote)
            .foregroundStyle(AppColors.danger)
            .fixedSize(horizontal: false, vertical: true)
    }

    private var accountSection: some View {
        ProductSheetSection("Nutzermeldung") {
            Text("Melde den heute am Regal beobachteten Preis. Die Meldung bleibt bis zur Prüfung ungeprüft.")
                .korbloText(13, relativeTo: .footnote)
                .fixedSize(horizontal: false, vertical: true)
            if let user = account.user {
                Label("Angemeldet: \(user.email ?? "E-Mail-Konto")", systemImage: "person.crop.circle.badge.checkmark")
            } else {
                Text("Zum Senden bitte mit E-Mail-Code anmelden. Deine Eingaben bleiben hier erhalten.")
                    .fixedSize(horizontal: false, vertical: true)
                NavigationLink { LoginScreen(account: account, purpose: .report) } label: { Text("Mit E-Mail anmelden") }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("report.login")
            }
        }
    }

    private var barcodeSection: some View {
        ProductSheetSection("Barcode · GTIN-13") {
            TextField("Genau 13 Ziffern", text: $model.gtin)
                .keyboardType(.numberPad)
                .focused($focusedInput, equals: .gtin)
                .accessibilityIdentifier("report.gtin")
                .productField { focusedInput = .gtin }
            Button { showsScanner = true } label: { Label("Barcode scannen", systemImage: "barcode.viewfinder") }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("report.scan")
            if !model.gtin.isEmpty && !PriceReportValidation.isValidGTIN(model.gtin) {
                fieldError(PriceReportFailure.invalidField("gtin").userMessage)
            }
            note("Nur Produkte mit gültiger GTIN-13 aus dem Korblo-Katalog können gemeldet werden.")
        }
    }

    private var storeSection: some View {
        ProductSheetSection("Filiale") {
            if model.canSearchStores {
                NavigationLink {
                    ReportStorePicker(model: model)
                } label: {
                    storeLinkLabel
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("report.store")
            } else {
                Text("Im Demo-Modus sind keine echten aktiven Filialen verfügbar. Eine Meldung kann nicht gesendet werden.")
                    .foregroundStyle(AppColors.inkSecondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("report.storeUnavailable")
            }
        }
    }

    private var storeLinkLabel: some View {
        HStack(spacing: Metrics.Space.three) {
            if let store = model.selectedStore {
                ReportStoreLabel(store: store)
            } else {
                Label("Filiale suchen", systemImage: "magnifyingglass")
                    .korbloText(15, .semibold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
            }
            Spacer(minLength: Metrics.Space.two)
            Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(AppColors.chevron)
                .accessibilityHidden(true)
        }
        .multilineTextAlignment(.leading)
        .frame(minHeight: Metrics.touch)
        .contentShape(Rectangle())
    }

    private var priceSection: some View {
        ProductSheetSection("Regalpreis in Euro") {
            TextField("Zum Beispiel 1,99", text: $model.priceText)
                .keyboardType(.decimalPad)
                .focused($focusedInput, equals: .price)
                .accessibilityIdentifier("report.price")
                .productField { focusedInput = .price }
            if !model.priceText.isEmpty && PriceReportValidation.price(model.priceText) == nil {
                fieldError(PriceReportFailure.invalidField("price").userMessage)
            }
            Toggle("Angebot", isOn: $model.isOffer)
                .tint(AppColors.action)
                .frame(minHeight: Metrics.touch)
            if model.isOffer {
                Toggle("Gültigkeitsdatum angeben", isOn: $model.includesValidity)
                    .tint(AppColors.action)
                    .frame(minHeight: Metrics.touch)
                if model.includesValidity {
                    DatePicker("Gültig bis", selection: $model.validUntil,
                               in: Calendar.preisfuchs.startOfDay(for: .now)..., displayedComponents: .date)
                        .frame(minHeight: Metrics.touch)
                }
            }
        }
    }

    private var photoSection: some View {
        ProductSheetSection("Foto") {
            Text("Fotos sind derzeit nicht verfügbar. Du kannst den Preis ohne Foto melden.")
                .foregroundStyle(AppColors.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("report.photoUnavailable")
        }
    }
}

/// Server-side store search: about 30,000 active stores are too many for a picker.
private struct ReportStorePicker: View {
    @Bindable var model: PriceReportModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        List {
            Group {
                if model.isSearchingStores {
                    ProgressView("Filialen werden gesucht …")
                }
                ForEach(model.storeResults) { store in
                    Button {
                        model.selectStore(store)
                        dismiss()
                    } label: {
                        HStack {
                            ReportStoreLabel(store: store)
                            Spacer()
                            if store.id == model.selectedStore?.id {
                                Image(systemName: "checkmark").foregroundStyle(AppColors.accent)
                            }
                        }
                        .frame(minHeight: Metrics.touch)
                    }
                    .accessibilityIdentifier("report.storeResult")
                }
                if let message = model.storeMessage, !model.isSearchingStores {
                    Text(message).foregroundStyle(AppColors.inkSecondary)
                } else if ReportStoreSearch.terms(model.storeQuery).isEmpty {
                    Text("Suche nach Ort, Postleitzahl oder Markt, zum Beispiel „12345“ oder „Rewe“.")
                        .foregroundStyle(AppColors.inkSecondary)
                } else if model.storeResultsMayBeIncomplete {
                    Text("Es werden höchstens \(ReportStoreSearch.limit) Filialen angezeigt. Ergänze Ort oder Postleitzahl, um die Suche einzugrenzen.")
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
            .listRowSeparatorTint(AppColors.divider)
        }
        .searchable(text: $model.storeQuery, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: "Ort, PLZ oder Markt")
        .autocorrectionDisabled()
        .task(id: model.storeQuery) {
            // Short pause so typing does not send a request per letter.
            do { try await Task.sleep(for: .milliseconds(300)) } catch { return }
            await model.searchStores()
        }
        .korbloScreen()
        .navigationTitle("Filiale wählen")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct ReportStoreLabel: View {
    let store: ReportStore

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(store.name)
                .korbloText(15, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            if let address = store.address {
                Text(address)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
