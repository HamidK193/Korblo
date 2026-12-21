import PhotosUI
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit
import VisionKit

/// Einstieg im Produktblatt neben „Preis melden“. Schlichter Knopf ohne eigenen Stil: Die Produktseite
/// gestaltet ihn von außen (`.buttonStyle(.productActionRow)`).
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
    /// Im Prüfschritt fragen „Schließen“ und „Anderes Foto“ nach, bevor die Korrekturen verloren gehen.
    @State private var confirmingDiscard = false
    /// Was nach „Verwerfen“ geschieht; eigener Wert, damit er das Schließen des Dialogs überlebt.
    @State private var discardRequest = Discard.close
    @Environment(\.dismiss) private var dismiss
    @Environment(\.appLanguage) private var language

    private enum Discard { case close, retake }

    private func askToDiscard(_ request: Discard) {
        discardRequest = request
        confirmingDiscard = true
    }

    init(account: AccountModel, service: (any ReceiptServicing)?, articleSearch: (any ArticleSearchServicing)?) {
        self.account = account
        _model = State(initialValue: ReceiptScanModel(
            service: service, articleSearch: articleSearch,
            postalCode: UserDefaults.standard.string(forKey: LocationPreference.postalCodeKey)))
    }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    switch model.step {
                    case .done:
                        doneSection
                    case .review:
                        reviewSections
                    default:
                        captureSections
                    }
                }
                .listRowBackground(AppColors.card)
            }
            .disabled(model.isSending)
            // Nur das Aussehen wie auf allen anderen Seiten (Seitenfarbe, Karten, Knöpfe); Ablauf unverändert.
            .korbloScreen()
            .navigationTitle("Kassenbon scannen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(LocalizedStringKey(model.step == .done ? "Fertig" : "Schließen")) {
                        if model.step == .review { askToDiscard(.close) } else { dismiss() }
                    }
                    .disabled(model.isSending)
                }
            }
            .confirmationDialog("Positionen verwerfen?", isPresented: $confirmingDiscard, titleVisibility: .visible) {
                Button("Verwerfen", role: .destructive) {
                    if discardRequest == .retake { model.retake() } else { dismiss() }
                }
                Button("Weiter prüfen", role: .cancel) {}
            } message: {
                Text("Die erkannten Positionen und deine Änderungen gehen dabei verloren.")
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
        // Der Knopf-Stil der aufrufenden Zeile (Produktseite: `.productActionRow`) gilt nicht für die Knöpfe im Blatt.
        .buttonStyle(.automatic)
        .interactiveDismissDisabled(model.isSending || model.step == .review)
        .environment(\.calendar, .preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
    }

    // MARK: Foto

    @ViewBuilder
    private var captureSections: some View {
        Section {
            HStack(alignment: .top, spacing: Metrics.Space.three) {
                IconBadge(systemImage: "doc.text.viewfinder", size: 44)
                Text("Fotografiere deinen Kassenbon. Die Texterkennung läuft auf deinem iPhone, der Bon-Text wird erst gesendet, wenn du „Bon prüfen“ antippst.")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        accountSection
        if !model.isAvailable {
            Section {
                Text(LocalizedStringKey(ReceiptFailure.unavailable.userMessage)).foregroundStyle(AppColors.inkSecondary)
                    .accessibilityIdentifier("receipt.unavailable")
            }
        }
        switch model.step {
        case .recognizing:
            Section {
                ProgressView("Text wird erkannt …")
                    .tint(AppColors.inkSecondary)
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(maxWidth: .infinity)
            }
        case .recognized, .loadingPreview:
            recognizedSection
        default:
            photoButtons
        }
        if let message = model.photoMessage {
            Section { Text(LocalizedStringKey(message)).foregroundStyle(AppColors.accent).accessibilityIdentifier("receipt.photoError") }
        }
        if let failure = model.failure {
            receiptError(failure)
        }
    }

    @ViewBuilder
    private var accountSection: some View {
        if account.user == nil {
            KorbloSection("Anmeldung") {
                Text("Kassenbons kannst du nur angemeldet senden. Melde dich mit Apple, Google oder per E-Mail an.")
                    .foregroundStyle(AppColors.ink)
                    .accessibilityIdentifier("receipt.accountRequired")
                NavigationLink { LoginScreen(account: account) } label: {
                    Text("Anmelden")
                        .korbloText(15, .semibold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.accent)
                }
                .accessibilityIdentifier("receipt.login")
            }
        }
    }

    private var photoButtons: some View {
        Section {
            if VNDocumentCameraViewController.isSupported {
                Button { showsCamera = true } label: {
                    ReceiptActionLabel(title: "Bon fotografieren", systemImage: "camera", tint: AppColors.tintRed)
                }
                .accessibilityIdentifier("receipt.camera")
            }
            PhotosPicker(selection: $pickerItem, matching: .images) {
                ReceiptActionLabel(title: "Foto auswählen", systemImage: "photo", tint: AppColors.tintBlue)
            }
            .accessibilityIdentifier("receipt.library")
        } footer: {
            Text("Tipp: Bon glatt hinlegen, gutes Licht, der ganze Bon im Bild. Lange Bons kannst du in bis zu \(ReceiptTextRecognizer.maxPages) Teilen fotografieren.")
                .foregroundStyle(AppColors.inkSecondary)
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
                    .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
                    .accessibilityLabel("Foto vom Kassenbon")
            }
            let count = model.lines.count
            Label(count == 1 ? language.text("1 Zeile erkannt")
                  : language.text("%lld Zeilen erkannt", fallback: "%lld Zeilen erkannt", count), systemImage: "text.viewfinder")
                .korbloText(15, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .accessibilityIdentifier("receipt.lineCount")
            Button {
                Task { await model.loadPreview(account: account) }
            } label: {
                HStack(spacing: Metrics.Space.two) {
                    if model.step == .loadingPreview { ProgressView().tint(AppColors.inkSecondary) }
                    Text(LocalizedStringKey(model.step == .loadingPreview ? "Bon wird gelesen …" : "Bon prüfen"))
                }
            }
            .buttonStyle(.korbloPrimary)
            .disabled(model.step == .loadingPreview || account.user == nil || !model.isAvailable)
            .accessibilityIdentifier("receipt.preview")
            .listRowSeparator(.hidden)
            Button("Anderes Foto") { model.retake() }
                .buttonStyle(.korbloSecondary)
                .disabled(model.step == .loadingPreview)
                .opacity(model.step == .loadingPreview ? 0.5 : 1)
        } footer: {
            Text("Erst jetzt wird der erkannte Text an Korblo gesendet.")
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    // MARK: Prüfen

    @ViewBuilder
    private var reviewSections: some View {
        accountSection
        KorbloSection("Markt") {
            Picker("Kette", selection: Binding(get: { model.chainChoice }, set: { model.selectChain($0) })) {
                Text("Bitte wählen").tag(nil as String?)
                ForEach(model.chainOptions) { option in Text(option.title).tag(Optional(option.id)) }
            }
            .pickerStyle(.navigationLink)
            .accessibilityIdentifier("receipt.chain")
            if let hint = model.unsupportedChainHint {
                Text(LocalizedStringKey(hint)).font(.footnote).foregroundStyle(AppColors.warning)
            }
            if model.chainChoice != nil {
                NavigationLink { ReceiptStorePicker(model: model) } label: {
                    LabeledContent("Filiale (optional)") {
                        Text(model.selectedStore?.label ?? language.text("Weiß ich nicht"))
                            .lineLimit(2)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .accessibilityIdentifier("receipt.store")
            }
        }
        if model.isNetto {
            // Netto hat zwei Firmen mit eigenen Preisen: nie raten (docs/KASSENBON.md, „Netto: welche Firma?“).
            Section {
                Picker(LocalizedStringKey(ReceiptNetto.question), selection: Binding(get: { model.nettoMember }, set: { id in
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
                Text(LocalizedStringKey(ReceiptNetto.question)).foregroundStyle(AppColors.inkSecondary)
            } footer: {
                VStack(alignment: .leading, spacing: Metrics.Space.one) {
                    Text(LocalizedStringKey(ReceiptNetto.questionHint))
                    if model.nettoMember == nil { Text("Du kannst auch oben deine Filiale wählen.") }
                }
                .foregroundStyle(AppColors.inkSecondary)
            }
        }
        KorbloSection("Kaufdatum") {
            DatePicker(selection: $model.purchaseDate,
                       in: ReceiptValidation.purchaseDateRange(), displayedComponents: .date) {
                Text(language.text("Gekauft am"))
            }
            .environment(\.locale, Locale(identifier: "de_DE"))
            .accessibilityIdentifier("receipt.date")
            if let hint = model.dateHint {
                dateHint(hint).font(.footnote).foregroundStyle(AppColors.warning)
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
                    Button(LocalizedStringKey(row.isIncluded ? "Weglassen" : "Übernehmen")) {
                        model.setIncluded(rowID: row.id, !row.isIncluded)
                    }
                    .tint(row.isIncluded ? AppColors.accent : AppColors.savings)
                }
                .accessibilityIdentifier("receipt.row.\(row.id)")
            }
        } header: {
            Text("Positionen (\(model.rows.filter(\.isIncluded).count) von \(model.rows.count))")
                .foregroundStyle(AppColors.inkSecondary)
        } footer: {
            Text("Antippen, um den Artikel zu ändern oder die Position wegzulassen.")
                .foregroundStyle(AppColors.inkSecondary)
        }
        if !model.skipped.isEmpty {
            Section {
                DisclosureGroup("Nicht übernommen (\(model.skipped.count))", isExpanded: $showsSkipped) {
                    ForEach(Array(model.skipped.enumerated()), id: \.offset) { _, line in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(line.lineText).font(.footnote.monospaced()).foregroundStyle(AppColors.ink)
                            Text(LocalizedStringKey(line.reasonText)).font(.caption).foregroundStyle(AppColors.inkSecondary)
                        }
                    }
                }
                .tint(AppColors.accent)
                .accessibilityIdentifier("receipt.skipped")
            }
        }
        Section {
            Label {
                Text("Preise werden geprüft, bevor sie erscheinen. Das Foto dient nur als Beleg und wird nach der Prüfung gelöscht. Die Preise gehen nur in die Korblo-Datenbank. Preise vom Bon sind Beobachtungen mit Kaufdatum, keine Garantie.")
                    .font(.footnote)
                    .foregroundStyle(AppColors.savings)
            } icon: {
                Image(systemName: "checkmark.shield").foregroundStyle(AppColors.savings)
            }
            .accessibilityIdentifier("receipt.reviewNotice")
            .listRowBackground(AppColors.savingsSoft)
        }
        if let failure = model.failure {
            receiptError(failure)
        }
        Section {
            Button("Anderes Foto") { askToDiscard(.retake) }
                .buttonStyle(.korbloSecondary)
        }
    }

    /// Feste Leiste unten: Hinweis, was noch fehlt, und die Hauptaktion in Tomate.
    private var submitBar: some View {
        VStack(spacing: Metrics.Space.two) {
            if account.user == nil {
                Text(LocalizedStringKey(ReceiptFailure.loginRequired.userMessage))
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
            } else if let problem = model.submitProblem {
                Text(LocalizedStringKey(problem))
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
            }
            Button { Task { await model.submit(account: account) } } label: {
                HStack(spacing: Metrics.Space.two) {
                    if model.isSending { ProgressView().tint(AppColors.inkSecondary) }
                    Text(LocalizedStringKey(model.isSending ? "Wird gesendet …" : "Bon senden"))
                }
            }
            .buttonStyle(.korbloPrimary)
            .disabled(!model.canSubmit(account: account))
            .accessibilityIdentifier("receipt.submit")
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, Metrics.page)
        .padding(.vertical, Metrics.Space.three)
        .background(AppColors.chrome)
        .overlay(alignment: .top) {
            Rectangle().fill(AppColors.chromeLine).frame(height: 1)
        }
    }

    private var doneSection: some View {
        KorbloSection("Bon gesendet") {
            VStack(spacing: Metrics.Space.three) {
                IconBadge(systemImage: "checkmark", size: 56)
                Text(LocalizedStringKey(ReceiptFailure.successMessage))
                    .korbloDisplay(19, relativeTo: .title3)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityIdentifier("receipt.sent")
                Text("Angenommene Preise erscheinen mit dem Kaufdatum. Das Foto löschen wir nach der Prüfung.")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                Button("Fertig") { dismiss() }
                    .buttonStyle(.korbloPrimary)
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(.vertical, Metrics.Space.two)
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

    private func dateHint(_ hint: ReceiptScanModel.DateHint) -> Text {
        switch hint {
        case .outsideAllowedRange(let date):
            Text("Auf dem Bon steht der \(PriceFormatting.date(date.startOfDay())). Bons können wir nur bis 30 Tage nach dem Kauf annehmen.")
        case .missing:
            Text("Kaufdatum nicht erkannt. Bitte prüfe das Datum.")
        }
    }

    private func receiptError(_ failure: ReceiptFailure) -> some View {
        Section {
            Text(language.receiptError(failure)).foregroundStyle(AppColors.accent).accessibilityIdentifier("receipt.error")
        }
    }
}

extension AppLanguage {
    func receiptError(_ failure: ReceiptFailure) -> String {
        guard let (position, label) = failure.invalidItemPosition else { return text(failure.userMessage) }
        if let label {
            return text("Bitte prüfe Position %lld (%@).", fallback: "Bitte prüfe Position %lld (%@).", position, text(label))
        }
        return text("Bitte prüfe Position %lld.", fallback: "Bitte prüfe Position %lld.", position)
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

/// Zeile für „Bon fotografieren“ und „Foto auswählen“: Symbol in Farbe und Titel wie in den Profil-Gruppen.
private struct ReceiptActionLabel: View {
    let title: LocalizedStringKey
    let systemImage: String
    let tint: Color

    var body: some View {
        HStack(spacing: Metrics.Space.three) {
            TintedIcon(systemImage: systemImage, tint: tint)
            Text(title)
                .korbloText(15, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(AppColors.chevron)
                .accessibilityHidden(true)
        }
        .frame(minHeight: Metrics.touch)
        .contentShape(Rectangle())
    }
}

private struct ReceiptRowLabel: View {
    let row: ReceiptReviewRow

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(row.item.name)
                    .korbloText(15, .semibold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                Spacer(minLength: 8)
                Text(ReceiptFormatting.amount(row.item))
                    .korbloDisplay(15, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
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
            KorbloEmptyState("Position nicht gefunden", systemImage: "doc.text")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(AppColors.paper)
        }
    }

    private func content(_ row: ReceiptReviewRow) -> some View {
        List {
            Group {
                KorbloSection("Vom Bon") {
                    Text(row.item.lineText).font(.footnote.monospaced()).foregroundStyle(AppColors.ink)
                    LabeledContent("Erkannt") {
                        Text(row.item.name).foregroundStyle(AppColors.inkSecondary)
                    }
                    LabeledContent(LocalizedStringKey(row.item.isWeighed ? "Gewicht und Kilopreis" : "Menge und Preis")) {
                        Text(ReceiptFormatting.amount(row.item)).foregroundStyle(AppColors.inkSecondary)
                    }
                    Toggle("Position übernehmen", isOn: Binding(get: { row.isIncluded },
                                                                set: { model.setIncluded(rowID: rowID, $0) }))
                        .tint(AppColors.savingsFill)
                        .accessibilityIdentifier("receipt.item.include")
                }
                if !row.item.candidates.isEmpty {
                    KorbloSection("Vorschläge") {
                        ForEach(row.item.candidates) { candidate in
                            articleButton(id: candidate.articleID, label: candidate.label, row: row)
                        }
                    }
                }
                if model.articleSearch != nil {
                    KorbloSection("Im Katalog suchen") {
                        if isSearching {
                            ProgressView("Suche …")
                                .tint(AppColors.inkSecondary)
                                .foregroundStyle(AppColors.inkSecondary)
                        }
                        ForEach(hits) { hit in
                            articleButton(id: hit.articleId, label: Self.label(hit), row: row)
                        }
                        if let searchMessage, !isSearching {
                            Text(LocalizedStringKey(searchMessage)).font(.footnote).foregroundStyle(AppColors.inkSecondary)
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
                    .buttonStyle(.korbloSecondary)
                    .disabled(row.articleID == nil)
                    .opacity(row.articleID == nil ? 0.5 : 1)
                } footer: {
                    Text("Positionen ohne Artikel bleiben als Beleg dabei, ihre Preise werden aber nicht übernommen.")
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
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
            Group {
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
                        .tint(AppColors.inkSecondary)
                        .foregroundStyle(AppColors.inkSecondary)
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
                    Text(LocalizedStringKey(message)).foregroundStyle(AppColors.inkSecondary)
                } else if ReportStoreSearch.terms(model.storeQuery).isEmpty {
                    Text("Suche nach Ort, Postleitzahl oder Markt, zum Beispiel „12345“ oder „Rewe“.")
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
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
