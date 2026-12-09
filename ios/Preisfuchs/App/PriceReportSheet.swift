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
            Form {
                Group {
                    if let input = model.submittedPayload, model.receipt != nil {
                        KorbloSection("Meldung gespeichert") {
                            Label("ungeprüft", systemImage: "clock")
                                .accessibilityIdentifier("report.unverified")
                            LabeledContent("Quelle") { Text("Nutzermeldung").foregroundStyle(AppColors.inkSecondary) }
                            LabeledContent("Datum") {
                                Text(LocalDate(string: input.observedOn).map { PriceFormatting.shortDate($0) } ?? input.observedOn)
                                    .foregroundStyle(AppColors.inkSecondary)
                            }
                            LabeledContent("Preis") {
                                Text(PriceFormatting.euro(input.price)).foregroundStyle(AppColors.inkSecondary)
                            }
                            Text("Danke! Deine Meldung wird geprüft und ist noch nicht Teil der Preis-Rangliste.")
                        }
                    } else {
                        accountSection
                        barcodeSection
                        storeSection
                        priceSection
                        KorbloSection("Foto") {
                            Text("Fotos sind derzeit nicht verfügbar. Du kannst den Preis ohne Foto melden.")
                                .foregroundStyle(AppColors.inkSecondary)
                                .accessibilityIdentifier("report.photoUnavailable")
                        }
                        if let failure = model.failure {
                            Section { Text(failure.userMessage).foregroundStyle(AppColors.accent).accessibilityIdentifier("report.error") }
                        }
                    }
                }
                .listRowBackground(AppColors.card)
            }
            .disabled(model.isSending)
            .korbloScreen()
            .navigationTitle("Preis melden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() }.disabled(model.isSending) }
                ToolbarItemGroup(placement: .keyboard) { Spacer(); Button("Tastatur schließen") { focusedInput = nil } }
            }
            .safeAreaInset(edge: .bottom) {
                if model.receipt == nil {
                    Button { Task { await model.submit(account: account) } } label: {
                        HStack {
                            if model.isSending { ProgressView() }
                            Text(model.isSending ? "Wird gesendet …" : "Preis als ungeprüft melden")
                        }
                        .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(AppColors.action)
                    .disabled(!model.canSubmit(account: account))
                    .padding()
                    .background(.regularMaterial)
                    .accessibilityIdentifier("report.submit")
                }
            }
            .sheet(isPresented: $showsScanner) { BarcodeScannerSheet(gtin: $model.gtin) }
        }
        .interactiveDismissDisabled(model.isSending)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    private var accountSection: some View {
        KorbloSection("Nutzermeldung") {
            Text("Melde den heute am Regal beobachteten Preis. Die Meldung bleibt bis zur Prüfung ungeprüft.")
                .font(.footnote)
            if let user = account.user {
                Label("Angemeldet: \(user.email ?? "E-Mail-Konto")", systemImage: "person.crop.circle.badge.checkmark")
            } else {
                Text("Zum Senden bitte mit E-Mail-Code anmelden. Deine Eingaben bleiben hier erhalten.")
                NavigationLink { LoginScreen(account: account, purpose: .report) } label: { Text("Mit E-Mail anmelden") }
                    .accessibilityIdentifier("report.login")
            }
        }
    }

    private var barcodeSection: some View {
        KorbloSection("Barcode · GTIN-13") {
            TextField("Genau 13 Ziffern", text: $model.gtin)
                .keyboardType(.numberPad)
                .focused($focusedInput, equals: .gtin)
                .accessibilityIdentifier("report.gtin")
            Button { showsScanner = true } label: { Label("Barcode scannen", systemImage: "barcode.viewfinder") }
                .accessibilityIdentifier("report.scan")
            if !model.gtin.isEmpty && !PriceReportValidation.isValidGTIN(model.gtin) {
                Text(PriceReportFailure.invalidField("gtin").userMessage).font(.footnote).foregroundStyle(AppColors.accent)
            }
            Text("Nur Produkte mit gültiger GTIN-13 aus dem Korblo-Katalog können gemeldet werden.")
                .font(.footnote).foregroundStyle(AppColors.inkSecondary)
        }
    }

    private var storeSection: some View {
        KorbloSection("Filiale") {
            if model.canSearchStores {
                NavigationLink {
                    ReportStorePicker(model: model)
                } label: {
                    if let store = model.selectedStore {
                        ReportStoreLabel(store: store)
                    } else {
                        Label("Filiale suchen", systemImage: "magnifyingglass")
                    }
                }
                .accessibilityIdentifier("report.store")
            } else {
                Text("Im Demo-Modus sind keine echten aktiven Filialen verfügbar. Eine Meldung kann nicht gesendet werden.")
                    .foregroundStyle(AppColors.inkSecondary)
                    .accessibilityIdentifier("report.storeUnavailable")
            }
        }
    }

    private var priceSection: some View {
        KorbloSection("Regalpreis in Euro") {
            TextField("Zum Beispiel 1,99", text: $model.priceText)
                .keyboardType(.decimalPad)
                .focused($focusedInput, equals: .price)
                .accessibilityIdentifier("report.price")
            if !model.priceText.isEmpty && PriceReportValidation.price(model.priceText) == nil {
                Text(PriceReportFailure.invalidField("price").userMessage).font(.footnote).foregroundStyle(AppColors.accent)
            }
            Toggle("Angebot", isOn: $model.isOffer)
            if model.isOffer {
                Toggle("Gültigkeitsdatum angeben", isOn: $model.includesValidity)
                if model.includesValidity {
                    DatePicker("Gültig bis", selection: $model.validUntil,
                               in: Calendar.preisfuchs.startOfDay(for: .now)..., displayedComponents: .date)
                }
            }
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
                    }
                    .accessibilityIdentifier("report.storeResult")
                }
                if let message = model.storeMessage, !model.isSearchingStores {
                    Text(message).foregroundStyle(AppColors.inkSecondary)
                } else if ReportStoreSearch.terms(model.storeQuery).isEmpty {
                    Text("Suche nach Ort, Postleitzahl oder Markt, zum Beispiel „70173“ oder „Lidl Stuttgart“.")
                        .foregroundStyle(AppColors.inkSecondary)
                } else if model.storeResultsMayBeIncomplete {
                    Text("Es werden höchstens \(ReportStoreSearch.limit) Filialen angezeigt. Ergänze Ort oder Postleitzahl, um die Suche einzugrenzen.")
                        .font(.footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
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
            Text(store.name).foregroundStyle(AppColors.ink)
            if let address = store.address {
                Text(address).font(.footnote).foregroundStyle(AppColors.inkSecondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
