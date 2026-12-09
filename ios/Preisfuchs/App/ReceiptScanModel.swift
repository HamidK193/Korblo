import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain
import UIKit

/// Ablauf „Kassenbon scannen“ (docs/KASSENBON.md): Foto → Texterkennung auf dem Gerät → Vorschau vom Server
/// → Prüfen → Foto hochladen → Einreichen.
@MainActor
@Observable
final class ReceiptScanModel {
    enum Step: Equatable {
        case capture, recognizing, recognized, loadingPreview, review, done
    }

    private let service: (any ReceiptServicing)?
    let articleSearch: (any ArticleSearchServicing)?
    private(set) var step = Step.capture
    private(set) var photoJPEG: Data?
    /// Vorschaubild des Belegs (einmal dekodiert).
    private(set) var previewImage: UIImage?
    private(set) var lines: [String] = []
    private(set) var preview: ReceiptPreview?
    var rows: [ReceiptReviewRow] = []
    /// Eintrag der Marktwahl: `retailers.id` oder bei Netto die Kette `netto` (docs/KASSENBON.md).
    private(set) var chainChoice: String?
    /// Bei Netto die Firma (`netto_md`/`netto_dansk`): vom Bon, aus „Welcher Netto?“ oder von der Filiale.
    private(set) var nettoMember: String?
    var purchaseDate = Calendar.preisfuchs.startOfDay(for: .now)
    /// Hinweis zum erkannten Datum (fehlt oder älter als 30 Tage).
    private(set) var dateHint: String?
    private(set) var selectedStore: ReceiptStore?
    var storeQuery = ""
    private(set) var storeResults: [ReceiptStore] = []
    private(set) var isSearchingStores = false
    private(set) var storeMessage: String?
    private(set) var isSending = false
    private(set) var failure: ReceiptFailure?
    /// Fehlertext beim Foto bzw. bei der Texterkennung.
    private(set) var photoMessage: String?
    private(set) var receiptID: UUID?
    /// Bereits hochgeladenes Foto; bei einem erneuten Versuch nicht noch einmal hochladen.
    private var uploadedPhotoPath: String?
    private var storeSearchGeneration = 0
    private var recognitionGeneration = 0

    var isAvailable: Bool { service != nil }

    init(service: (any ReceiptServicing)?, articleSearch: (any ArticleSearchServicing)?, postalCode: String? = nil) {
        self.service = service
        self.articleSearch = articleSearch
        if let postalCode, LocationPreference.isValidPostalCode(postalCode) { storeQuery = postalCode }
    }

    // MARK: Foto und Texterkennung

    /// Seiten als Bilddaten (Kamera oder Mediathek); Erkennung läuft abseits des Hauptthreads.
    func recognize(pages: [Data]) async {
        recognitionGeneration += 1
        let generation = recognitionGeneration
        step = .recognizing
        photoMessage = nil
        failure = nil
        resetAfterPhoto()
        do {
            let prepared = try await Task.detached(priority: .userInitiated) {
                try ReceiptTextRecognizer.prepare(pages: pages)
            }.value
            guard generation == recognitionGeneration else { return }
            photoJPEG = prepared.jpeg
            previewImage = UIImage(data: prepared.jpeg)
            lines = prepared.lines
            if prepared.lines.isEmpty {
                photoMessage = ReceiptFailure.noText.userMessage
                step = .capture
            } else {
                step = .recognized
            }
        } catch {
            guard generation == recognitionGeneration else { return }
            photoJPEG = nil
            previewImage = nil
            lines = []
            photoMessage = "Das Foto konnte nicht gelesen werden. Bitte versuche es mit einem anderen Foto."
            step = .capture
        }
    }

    func photoFailed(_ message: String) {
        photoMessage = message
        if step == .recognizing { step = .capture }
    }

    func retake() {
        recognitionGeneration += 1
        photoJPEG = nil
        previewImage = nil
        lines = []
        photoMessage = nil
        failure = nil
        resetAfterPhoto()
        step = .capture
    }

    private func resetAfterPhoto() {
        preview = nil
        rows = []
        chainChoice = nil
        nettoMember = nil
        selectedStore = nil
        storeResults = []
        dateHint = nil
        uploadedPhotoPath = nil
        receiptID = nil
    }

    // MARK: Vorschau

    func loadPreview(account: AccountModel) async {
        guard step == .recognized, !lines.isEmpty else { return }
        failure = nil
        guard account.user != nil else { failure = .loginRequired; return }
        guard let service else { failure = .unavailable; return }
        step = .loadingPreview
        do {
            let result = try await service.previewReceipt(lines: lines, retailerID: nil)
            guard step == .loadingPreview else { return }
            apply(result)
            step = .review
        } catch is CancellationError {
            if step == .loadingPreview { step = .recognized }
        } catch {
            guard step == .loadingPreview else { return }
            step = .recognized
            handle(error, account: account)
        }
    }

    private func apply(_ result: ReceiptPreview) {
        preview = result
        rows = ReceiptReview.rows(for: result)
        // Netto: Kette vorwählen und die Firma nur, wenn sie eindeutig ist (sonst „Welcher Netto?“).
        let initial = ReceiptNetto.initialChoice(retailerID: result.retailerID, retailerHint: result.retailerHint,
                                                 lines: lines)
        chainChoice = initial.chain
        nettoMember = initial.member
        if let text = result.purchasedOn, let date = LocalDate(string: text) {
            if ReceiptValidation.isAllowedPurchaseDate(text) {
                purchaseDate = date.startOfDay()
                dateHint = nil
            } else {
                dateHint = "Auf dem Bon steht der \(PriceFormatting.date(date.startOfDay())). Bons können wir nur bis 30 Tage nach dem Kauf annehmen."
            }
        } else {
            dateHint = "Kaufdatum nicht erkannt. Bitte prüfe das Datum."
        }
    }

    var purchasedOn: String { PriceReportValidation.dateString(purchaseDate) }

    /// `retailer_id` für den Bon; bei Netto immer die Firma (`netto` = noch offen, Senden gesperrt).
    var retailerID: String? {
        ReceiptNetto.retailerID(choice: chainChoice, member: nettoMember, storeRetailerID: selectedStore?.retailerID)
    }

    var isNetto: Bool { chainChoice == ReceiptNetto.chainID }

    /// Kette erkannt, aber (noch) nicht bei Korblo, z. B. dm.
    var unsupportedChainHint: String? {
        guard let preview, preview.isUnsupportedChain, chainChoice == nil else { return nil }
        return "Diese Kette ist bei Korblo noch nicht dabei. Bons von dort können wir leider noch nicht annehmen."
    }

    struct ChainOption: Identifiable, Hashable {
        let id: String
        let title: String
    }

    /// Auswahl: die üblichen Ketten plus eine erkannte, die es sonst nicht in der Liste gibt (z. B. Globus).
    var chainOptions: [ChainOption] {
        var options = ReceiptChain.allCases.map { ChainOption(id: $0.rawValue, title: $0.title) }
        if let recognized = preview?.retailerID, !ReceiptNetto.isMember(recognized),
           !options.contains(where: { $0.id == recognized }) {
            options.append(ChainOption(id: recognized, title: ReceiptChain.displayName(for: recognized)))
        }
        return options
    }

    /// Andere Kette: die gewählte Filiale gehört dann nicht mehr dazu.
    func selectChain(_ id: String?) {
        guard id != chainChoice else { return }
        chainChoice = id
        selectedStore = nil
        storeResults = []
        storeMessage = nil
        // Netto: Firma vom Bon übernehmen, wenn sie eindeutig ist; sonst fragen.
        if id == ReceiptNetto.chainID, nettoMember == nil {
            nettoMember = ReceiptNetto.member(lines: lines, serverHint: preview?.retailerHint)
        }
        clearRetailerFailure()
    }

    /// Antwort auf „Welcher Netto?“; eine Filiale der anderen Firma passt dann nicht mehr.
    func selectNettoMember(_ id: String) {
        guard ReceiptNetto.isMember(id), id != nettoMember else { return }
        nettoMember = id
        if let store = selectedStore, store.retailerID != id { selectedStore = nil }
        storeResults = []
        storeMessage = nil
        clearRetailerFailure()
    }

    private func clearRetailerFailure() {
        if failure == .invalidField("retailer_id") || failure == .invalidField("store_id") { failure = nil }
    }

    var skipped: [ReceiptSkippedLine] { preview?.skipped ?? [] }

    // MARK: Positionen

    func row(_ id: Int) -> ReceiptReviewRow? { rows.first { $0.id == id } }

    func chooseArticle(rowID: Int, articleID: UUID, label: String) {
        guard let index = rows.firstIndex(where: { $0.id == rowID }) else { return }
        rows[index].articleID = articleID
        rows[index].articleLabel = label
        rows[index].isIncluded = true
        clearItemFailure()
    }

    func clearArticle(rowID: Int) {
        guard let index = rows.firstIndex(where: { $0.id == rowID }) else { return }
        rows[index].articleID = nil
        rows[index].articleLabel = nil
        clearItemFailure()
    }

    func setIncluded(rowID: Int, _ included: Bool) {
        guard let index = rows.firstIndex(where: { $0.id == rowID }) else { return }
        rows[index].isIncluded = included
        clearItemFailure()
    }

    private func clearItemFailure() {
        if case .invalidField(let field) = failure, field.hasPrefix("items") { failure = nil }
    }

    // MARK: Filiale (optional)

    /// Gewählte Filiale; bei Netto bestimmt ihr Händler die Firma.
    func selectStore(_ store: ReceiptStore?) {
        selectedStore = store
        if let store, isNetto, ReceiptNetto.isMember(store.retailerID) { nettoMember = store.retailerID }
        if failure == .invalidField("store_id") { failure = nil }
    }

    func searchStores() async {
        storeSearchGeneration += 1
        let generation = storeSearchGeneration
        let retailerIDs = ReceiptNetto.storeRetailerIDs(choice: chainChoice, member: nettoMember)
        guard let service, !retailerIDs.isEmpty else {
            storeResults = []
            storeMessage = nil
            return
        }
        let query = storeQuery
        guard !ReportStoreSearch.terms(query).isEmpty else {
            storeResults = []
            storeMessage = nil
            isSearchingStores = false
            return
        }
        isSearchingStores = true
        storeMessage = nil
        defer { if generation == storeSearchGeneration { isSearchingStores = false } }
        do {
            let found = try await service.searchReceiptStores(retailerIDs: retailerIDs, matching: query)
            guard generation == storeSearchGeneration, !Task.isCancelled else { return }
            storeResults = found
            if found.isEmpty { storeMessage = "Keine Filiale dieser Kette gefunden. Versuche es mit Ort oder Postleitzahl." }
        } catch {
            guard generation == storeSearchGeneration, !Task.isCancelled, !(error is CancellationError) else { return }
            storeResults = []
            storeMessage = "Filialen konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut."
        }
    }

    // MARK: Senden

    var submitProblem: String? {
        ReceiptReview.problem(retailerID: retailerID, purchasedOn: purchasedOn, rows: rows)
    }

    func canSubmit(account: AccountModel) -> Bool {
        account.user != nil && service != nil && step == .review && !isSending && photoJPEG != nil && submitProblem == nil
    }

    func submit(account: AccountModel) async {
        guard step == .review, !isSending, receiptID == nil else { return }
        failure = nil
        guard account.user != nil else { failure = .loginRequired; return }
        guard let service else { failure = .unavailable; return }
        guard let jpeg = photoJPEG else { failure = .photoRequired; return }
        guard let retailerID, submitProblem == nil else { return }
        isSending = true
        defer { isSending = false }
        do {
            let path: String
            if let uploadedPhotoPath {
                path = uploadedPhotoPath
            } else {
                path = try await service.uploadReceiptPhoto(jpeg)
                uploadedPhotoPath = path
            }
            let submission = try ReceiptSubmission(retailerID: retailerID, storeID: selectedStore?.id,
                                                   purchasedOn: purchasedOn, photoPath: path,
                                                   items: ReceiptReview.submitItems(rows))
            receiptID = try await service.submitReceipt(submission)
            step = .done
        } catch is CancellationError {
            return
        } catch {
            handle(error, account: account)
        }
    }

    private func handle(_ error: Error, account: AccountModel) {
        let failure = error as? ReceiptFailure ?? (error is URLError ? .network : .server)
        self.failure = failure
        switch failure {
        case .loginRequired: account.requireLogin()
        // Foto fehlt auf dem Server: beim nächsten Versuch neu hochladen.
        case .photoMissing, .photoRequired, .invalidField("photo_path"): uploadedPhotoPath = nil
        case .invalidField("store_id"): selectedStore = nil
        default: break
        }
    }
}
