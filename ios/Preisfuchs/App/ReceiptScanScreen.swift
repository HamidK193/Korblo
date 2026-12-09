import PhotosUI
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit
import VisionKit

/// Einstieg im Produktblatt neben „Preis melden“.
struct ReceiptScanButton: View {
    let model: PriceListModel
    @State private var showsScan = false

    var body: some View {
        Button { showsScan = true } label: {
            Label("Ganzen Kassenbon scannen", systemImage: "doc.text.viewfinder")
        }
        .accessibilityIdentifier("receipt.open")
        .sheet(isPresented: $showsScan) {
            ReceiptScanScreen(account: model.account, service: model.receiptService,
                              articleSearch: model.receiptArticleSearch)
                .presentationDragIndicator(.visible)
        }
    }
}

/// „Kassenbon scannen“: Foto, Texterkennung auf dem iPhone, Prüfen, Senden (docs/KASSENBON.md).
struct ReceiptScanScreen: View {
    let account: AccountModel
    @State private var model: ReceiptScanModel
    @State private var pickerItem: PhotosPickerItem?
    @State private var showsCamera = false
    @State private var showsSkipped = false
    @Environment(\.dismiss) private var dismiss

    init(account: AccountModel, service: (any ReceiptServicing)?, articleSearch: (any ArticleSearchServicing)?) {
        self.account = account
        _model = State(initialValue: ReceiptScanModel(
            service: service, articleSearch: articleSearch,
            postalCode: UserDefaults.standard.string(forKey: LocationPreference.postalCodeKey)))
    }

    var body: some View {
        NavigationStack {
            Form {
                switch model.step {
                case .done:
                    doneSection
                case .review:
                    reviewSections
                default:
                    captureSections
                }
            }
            .disabled(model.isSending)
            // Nur die Seitenfarbe wie auf allen anderen Seiten; Ablauf unverändert.
            .korbloScreen()
            .navigationTitle("Kassenbon scannen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(model.step == .done ? "Fertig" : "Schließen") { dismiss() }.disabled(model.isSending)
                }
            }
            .safeAreaInset(edge: .bottom) {
                if model.step == .review { submitBar }
            }
            .onChange(of: pickerItem) { _, item in
                guard let item else { return }
                Task { await loadPicked(item) }
            }
            .fullScreenCover(isPresented: $showsCamera) {
                ReceiptDocumentCamera { pages in
                    showsCamera = false
                    Task { await model.recognize(pages: pages) }
                } onCancel: {
                    showsCamera = false
                } onFailure: {
                    showsCamera = false
                    model.photoFailed("Die Kamera ist gerade nicht verfügbar. Bitte wähle ein Foto aus.")
                }
                .ignoresSafeArea()
            }
        }
        .interactiveDismissDisabled(model.isSending || model.step == .review)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    // MARK: Foto

    @ViewBuilder
    private var captureSections: some View {
        Section {
            Text("Fotografiere deinen Kassenbon. Die Texterkennung läuft auf deinem iPhone, der Bon-Text wird erst gesendet, wenn du „Bon prüfen“ antippst.")
                .font(.footnote)
        }
        accountSection
        if !model.isAvailable {
            Section {
                Text(ReceiptFailure.unavailable.userMessage).foregroundStyle(AppColors.inkSecondary)
                    .accessibilityIdentifier("receipt.unavailable")
            }
        }
        switch model.step {
        case .recognizing:
            Section { ProgressView("Text wird erkannt …").frame(maxWidth: .infinity) }
        case .recognized, .loadingPreview:
            recognizedSection
        default:
            photoButtons
        }
        if let message = model.photoMessage {
            Section { Text(message).foregroundStyle(AppColors.accent).accessibilityIdentifier("receipt.photoError") }
        }
        if let failure = model.failure {
            Section { Text(failure.userMessage).foregroundStyle(AppColors.accent).accessibilityIdentifier("receipt.error") }
        }
    }

    @ViewBuilder
    private var accountSection: some View {
        if account.user == nil {
            Section("Anmeldung") {
                Text("Kassenbons kannst du nur angemeldet senden. Melde dich mit deinem E-Mail-Code an.")
                NavigationLink { LoginScreen(account: account) } label: { Text("Mit E-Mail anmelden") }
                    .accessibilityIdentifier("receipt.login")
            }
        }
    }

    private var photoButtons: some View {
        Section {
            if VNDocumentCameraViewController.isSupported {
                Button { showsCamera = true } label: {
                    Label("Bon fotografieren", systemImage: "camera")
                }
                .accessibilityIdentifier("receipt.camera")
            }
            PhotosPicker(selection: $pickerItem, matching: .images) {
                Label("Foto auswählen", systemImage: "photo")
            }
            .accessibilityIdentifier("receipt.library")
        } footer: {
            Text("Tipp: Bon glatt hinlegen, gutes Licht, der ganze Bon im Bild. Lange Bons kannst du in bis zu \(ReceiptTextRecognizer.maxPages) Teilen fotografieren.")
        }
    }

    private var recognizedSection: some View {
        Section {
            if let image = model.previewImage {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 220)
                    .frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .accessibilityLabel("Foto vom Kassenbon")
            }
            Label("\(model.lines.count) Zeilen erkannt", systemImage: "text.viewfinder")
                .accessibilityIdentifier("receipt.lineCount")
            Button {
                Task { await model.loadPreview(account: account) }
            } label: {
                HStack {
                    if model.step == .loadingPreview { ProgressView() }
                    Text(model.step == .loadingPreview ? "Bon wird gelesen …" : "Bon prüfen")
                }
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .disabled(model.step == .loadingPreview || account.user == nil || !model.isAvailable)
            .accessibilityIdentifier("receipt.preview")
            Button("Anderes Foto") { model.retake() }
                .disabled(model.step == .loadingPreview)
        } footer: {
            Text("Erst jetzt wird der erkannte Text an Korblo gesendet.")
        }
    }

    // MARK: Prüfen

    @ViewBuilder
    private var reviewSections: some View {
        accountSection
        Section("Markt") {
            Picker("Kette", selection: Binding(get: { model.chainChoice }, set: { model.selectChain($0) })) {
                Text("Bitte wählen").tag(nil as String?)
                ForEach(model.chainOptions) { option in Text(option.title).tag(Optional(option.id)) }
            }
            .pickerStyle(.navigationLink)
            .accessibilityIdentifier("receipt.chain")
            if let hint = model.unsupportedChainHint {
                Text(hint).font(.footnote).foregroundStyle(AppColors.warning)
            }
            if model.chainChoice != nil {
                NavigationLink { ReceiptStorePicker(model: model) } label: {
                    LabeledContent("Filiale (optional)") {
                        Text(model.selectedStore?.label ?? "Weiß ich nicht").lineLimit(2)
                    }
                }
                .accessibilityIdentifier("receipt.store")
            }
        }
        if model.isNetto {
            // Netto hat zwei Firmen mit eigenen Preisen: nie raten (docs/KASSENBON.md, „Netto: welche Firma?“).
            Section {
                Picker(ReceiptNetto.question, selection: Binding(get: { model.nettoMember }, set: { id in
                    if let id { model.selectNettoMember(id) }
                })) {
                    ForEach(ReceiptNetto.memberIDs, id: \.self) { id in
                        Text(ReceiptNetto.memberTitle(id)).tag(Optional(id))
                    }
                }
                .pickerStyle(.inline)
                .labelsHidden()
                .accessibilityIdentifier("receipt.nettoMember")
            } header: {
                Text(ReceiptNetto.question)
            } footer: {
                Text(model.nettoMember == nil
                     ? "\(ReceiptNetto.questionHint) Du kannst auch oben deine Filiale wählen."
                     : ReceiptNetto.questionHint)
            }
        }
        Section("Kaufdatum") {
            DatePicker("Gekauft am", selection: $model.purchaseDate,
                       in: ReceiptValidation.purchaseDateRange(), displayedComponents: .date)
                .accessibilityIdentifier("receipt.date")
            if let hint = model.dateHint {
                Text(hint).font(.footnote).foregroundStyle(AppColors.warning)
            }
        }
        Section {
            if model.rows.isEmpty {
                Text("Auf dem Bon wurden keine Positionen erkannt. Versuche ein schärferes Foto.")
                    .foregroundStyle(AppColors.inkSecondary)
            }
            ForEach(model.rows) { row in
                NavigationLink { ReceiptItemEditor(model: model, rowID: row.id) } label: {
                    ReceiptRowLabel(row: row)
                }
                .swipeActions {
                    Button(row.isIncluded ? "Weglassen" : "Übernehmen") {
                        model.setIncluded(rowID: row.id, !row.isIncluded)
                    }
                    .tint(row.isIncluded ? AppColors.accent : AppColors.savings)
                }
                .accessibilityIdentifier("receipt.row.\(row.id)")
            }
        } header: {
            Text("Positionen (\(model.rows.filter(\.isIncluded).count) von \(model.rows.count))")
        } footer: {
            Text("Antippen, um den Artikel zu ändern oder die Position wegzulassen.")
        }
        if !model.skipped.isEmpty {
            Section {
                DisclosureGroup("Nicht übernommen (\(model.skipped.count))", isExpanded: $showsSkipped) {
                    ForEach(Array(model.skipped.enumerated()), id: \.offset) { _, line in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(line.lineText).font(.footnote.monospaced())
                            Text(line.reasonText).font(.caption).foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                }
                .accessibilityIdentifier("receipt.skipped")
            }
        }
        Section {
            Label {
                Text("Preise werden geprüft, bevor sie erscheinen. Das Foto dient nur als Beleg und wird nach der Prüfung gelöscht. Die Preise gehen nur in die Korblo-Datenbank. Preise vom Bon sind Beobachtungen mit Kaufdatum, keine Garantie.")
                    .font(.footnote)
            } icon: {
                Image(systemName: "checkmark.shield")
            }
            .accessibilityIdentifier("receipt.reviewNotice")
        }
        if let failure = model.failure {
            Section { Text(failure.userMessage).foregroundStyle(AppColors.accent).accessibilityIdentifier("receipt.error") }
        }
        Section {
            Button("Anderes Foto") { model.retake() }
        }
    }

    private var submitBar: some View {
        VStack(spacing: 8) {
            if account.user == nil {
                Text(ReceiptFailure.loginRequired.userMessage).font(.footnote).foregroundStyle(AppColors.inkSecondary)
            } else if let problem = model.submitProblem {
                Text(problem).font(.footnote).foregroundStyle(AppColors.inkSecondary).multilineTextAlignment(.center)
            }
            Button { Task { await model.submit(account: account) } } label: {
                HStack {
                    if model.isSending { ProgressView() }
                    Text(model.isSending ? "Wird gesendet …" : "Bon senden")
                }
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .disabled(!model.canSubmit(account: account))
            .accessibilityIdentifier("receipt.submit")
        }
        .padding()
        .background(.regularMaterial)
    }

    private var doneSection: some View {
        Section("Bon gesendet") {
            Label(ReceiptFailure.successMessage, systemImage: "checkmark.circle")
                .accessibilityIdentifier("receipt.sent")
            Text("Angenommene Preise erscheinen mit dem Kaufdatum. Das Foto löschen wir nach der Prüfung.")
                .font(.footnote)
                .foregroundStyle(AppColors.inkSecondary)
            Button("Fertig") { dismiss() }
        }
    }

    private func loadPicked(_ item: PhotosPickerItem) async {
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            model.photoFailed("Das Foto konnte nicht geöffnet werden. Bitte versuche es erneut.")
            pickerItem = nil
            return
        }
        // Erneutes Auswählen desselben Fotos soll wieder auslösen.
        pickerItem = nil
        await model.recognize(pages: [data])
    }
}

// MARK: - Zeile, Artikelwahl, Filiale

enum ReceiptFormatting {
    private static func number(_ value: Decimal, fractionDigits: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "de_DE")
        formatter.numberStyle = .decimal
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = fractionDigits
        return formatter.string(from: NSDecimalNumber(decimal: value)) ?? "\(value)"
    }

    /// „1,19 €“, „2 × 1,79 €“ oder „0,756 kg × 1,49 €/kg“.
    static func amount(_ item: ReceiptPreviewItem) -> String {
        if item.isWeighed {
            return "\(number(item.quantity, fractionDigits: 3)) kg × \(PriceFormatting.euro(item.unitPrice))/kg"
        }
        if item.quantity != 1 {
            return "\(number(item.quantity, fractionDigits: 0)) × \(PriceFormatting.euro(item.unitPrice))"
        }
        return PriceFormatting.euro(item.unitPrice)
    }
}

private struct ReceiptRowLabel: View {
    let row: ReceiptReviewRow

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(row.item.name).font(.subheadline.weight(.semibold))
                Spacer(minLength: 8)
                Text(ReceiptFormatting.amount(row.item)).font(.subheadline).monospacedDigit()
            }
            if row.item.discount > 0 {
                Text("Rabatt \(PriceFormatting.euro(row.item.discount)) (zählt nicht zum Normalpreis)")
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
            }
            if !row.isIncluded {
                Label("Weggelassen", systemImage: "minus.circle").font(.caption).foregroundStyle(AppColors.inkSecondary)
            } else if let label = row.articleLabel {
                Label(label, systemImage: "checkmark.circle").font(.caption).foregroundStyle(AppColors.savings)
            } else {
                Label("Ohne Artikel – wird nicht übernommen", systemImage: "questionmark.circle")
                    .font(.caption).foregroundStyle(AppColors.warning)
            }
        }
        .opacity(row.isIncluded ? 1 : 0.6)
        .accessibilityElement(children: .combine)
    }
}

/// Artikel einer Position bestätigen, ändern (Vorschläge oder Katalogsuche) oder die Position weglassen.
private struct ReceiptItemEditor: View {
    let model: ReceiptScanModel
    let rowID: Int
    @State private var query = ""
    @State private var hits: [ArticleSearchHit] = []
    @State private var isSearching = false
    @State private var searchMessage: String?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        if let row = model.row(rowID) {
            content(row)
        } else {
            ContentUnavailableView("Position nicht gefunden", systemImage: "doc.text")
        }
    }

    private func content(_ row: ReceiptReviewRow) -> some View {
        List {
            Section("Vom Bon") {
                Text(row.item.lineText).font(.footnote.monospaced())
                LabeledContent("Erkannt", value: row.item.name)
                LabeledContent(row.item.isWeighed ? "Gewicht und Kilopreis" : "Menge und Preis",
                               value: ReceiptFormatting.amount(row.item))
                Toggle("Position übernehmen", isOn: Binding(get: { row.isIncluded },
                                                            set: { model.setIncluded(rowID: rowID, $0) }))
                    .accessibilityIdentifier("receipt.item.include")
            }
            if !row.item.candidates.isEmpty {
                Section("Vorschläge") {
                    ForEach(row.item.candidates) { candidate in
                        articleButton(id: candidate.articleID, label: candidate.label, row: row)
                    }
                }
            }
            if model.articleSearch != nil {
                Section("Im Katalog suchen") {
                    if isSearching { ProgressView("Suche …") }
                    ForEach(hits) { hit in
                        articleButton(id: hit.articleId, label: Self.label(hit), row: row)
                    }
                    if let searchMessage, !isSearching {
                        Text(searchMessage).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    } else if hits.isEmpty, !isSearching {
                        Text("Suchfeld oben nutzen, z. B. „Butter“ oder „Milbona Milch“.")
                            .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    }
                }
            }
            Section {
                Button("Ohne Artikel") {
                    model.clearArticle(rowID: rowID)
                    dismiss()
                }
                .disabled(row.articleID == nil)
            } footer: {
                Text("Positionen ohne Artikel bleiben als Beleg dabei, ihre Preise werden aber nicht übernommen.")
            }
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Artikel suchen")
        .autocorrectionDisabled()
        .task(id: query) { await search() }
        .korbloScreen()
        .navigationTitle(row.item.name)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func articleButton(id: UUID, label: String, row: ReceiptReviewRow) -> some View {
        Button {
            model.chooseArticle(rowID: rowID, articleID: id, label: label)
            dismiss()
        } label: {
            HStack {
                Text(label).foregroundStyle(AppColors.ink)
                Spacer()
                if row.articleID == id {
                    Image(systemName: "checkmark").foregroundStyle(AppColors.accent)
                }
            }
        }
        .accessibilityAddTraits(row.articleID == id ? .isSelected : [])
    }

    private static func label(_ hit: ArticleSearchHit) -> String {
        [hit.brandName, hit.name].compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: " ")
    }

    private func search() async {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let service = model.articleSearch, text.count >= 2 else {
            hits = []
            searchMessage = nil
            isSearching = false
            return
        }
        // Kurze Pause, damit nicht jeder Buchstabe eine Anfrage schickt.
        do { try await Task.sleep(for: .milliseconds(300)) } catch { return }
        isSearching = true
        searchMessage = nil
        do {
            let found = try await service.search(text, limit: 20)
            guard !Task.isCancelled else { return }
            hits = found
            searchMessage = found.isEmpty ? "Kein passender Artikel im Katalog." : nil
        } catch {
            guard !Task.isCancelled, !(error is CancellationError) else { return }
            hits = []
            searchMessage = "Die Suche ist gerade nicht erreichbar. Bitte versuche es erneut."
        }
        isSearching = false
    }
}

/// Filiale der gewählten Kette (optional), Suche nach Ort oder Postleitzahl.
private struct ReceiptStorePicker: View {
    @Bindable var model: ReceiptScanModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        List {
            Button {
                model.selectStore(nil)
                dismiss()
            } label: {
                HStack {
                    Text("Weiß ich nicht / andere Filiale").foregroundStyle(AppColors.ink)
                    Spacer()
                    if model.selectedStore == nil { Image(systemName: "checkmark").foregroundStyle(AppColors.accent) }
                }
            }
            if model.isSearchingStores {
                ProgressView("Filialen werden gesucht …")
            }
            ForEach(model.storeResults) { store in
                Button {
                    model.selectStore(store)
                    dismiss()
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.store.name).foregroundStyle(AppColors.ink)
                            if let address = store.store.address {
                                Text(address).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                            }
                            // Bei Netto: welche Firma (die gewählte Filiale bestimmt sie).
                            if model.isNetto {
                                Text(ReceiptNetto.memberTitle(store.retailerID))
                                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                            }
                        }
                        Spacer()
                        if store.id == model.selectedStore?.id {
                            Image(systemName: "checkmark").foregroundStyle(AppColors.accent)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if let message = model.storeMessage, !model.isSearchingStores {
                Text(message).foregroundStyle(AppColors.inkSecondary)
            } else if ReportStoreSearch.terms(model.storeQuery).isEmpty {
                Text("Suche nach Ort, Postleitzahl oder Markt, zum Beispiel „12345“ oder „Rewe“.")
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .searchable(text: $model.storeQuery, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: "Ort oder PLZ")
        .autocorrectionDisabled()
        .task(id: model.storeQuery) {
            do { try await Task.sleep(for: .milliseconds(300)) } catch { return }
            await model.searchStores()
        }
        .korbloScreen()
        .navigationTitle("Filiale wählen")
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - Dokumentscanner

/// Apples Dokumentscanner: schneidet den Bon zu und richtet ihn gerade aus (bessere Texterkennung).
@MainActor
private struct ReceiptDocumentCamera: UIViewControllerRepresentable {
    let onScan: ([Data]) -> Void
    let onCancel: () -> Void
    let onFailure: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onScan: onScan, onCancel: onCancel, onFailure: onFailure) }

    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let controller = VNDocumentCameraViewController()
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: VNDocumentCameraViewController, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, @preconcurrency VNDocumentCameraViewControllerDelegate {
        let onScan: ([Data]) -> Void
        let onCancel: () -> Void
        let onFailure: () -> Void

        init(onScan: @escaping ([Data]) -> Void, onCancel: @escaping () -> Void, onFailure: @escaping () -> Void) {
            self.onScan = onScan
            self.onCancel = onCancel
            self.onFailure = onFailure
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController,
                                          didFinishWith scan: VNDocumentCameraScan) {
            let pages = (0..<min(scan.pageCount, ReceiptTextRecognizer.maxPages)).compactMap { index in
                scan.imageOfPage(at: index).jpegData(compressionQuality: 0.9)
            }
            if pages.isEmpty { onFailure() } else { onScan(pages) }
        }

        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
            onCancel()
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
            onFailure()
        }
    }
}
