import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain

@MainActor
@Observable
final class PriceReportModel {
    private let service: (any PriceReportServicing)?
    var gtin = ""
    var priceText = ""
    var isOffer = false
    var includesValidity = true
    var validUntil = Date.now
    /// Search text of the store picker; starts with the saved postcode so nearby stores show first.
    var storeQuery = ""
    private(set) var selectedStore: ReportStore?
    private(set) var storeResults: [ReportStore] = []
    private(set) var isSearchingStores = false
    private(set) var storeMessage: String?
    private(set) var isSending = false
    private(set) var failure: PriceReportFailure?
    private(set) var receipt: PriceReportReceipt?
    private(set) var submittedPayload: PriceReportPayload?
    private var storeSearchGeneration = 0

    var canSearchStores: Bool { service != nil }
    /// The server returns at most `ReportStoreSearch.limit` stores; more may exist.
    var storeResultsMayBeIncomplete: Bool { storeResults.count >= ReportStoreSearch.limit }

    init(service: (any PriceReportServicing)?, postalCode: String? = nil) {
        self.service = service
        if let postalCode, LocationPreference.isValidPostalCode(postalCode) { storeQuery = postalCode }
    }

    func payload(now: Date = .now) throws -> PriceReportPayload {
        guard let store = selectedStore, store.isActive else {
            throw PriceReportFailure.invalidField("store_id")
        }
        guard let price = PriceReportValidation.price(priceText) else { throw PriceReportFailure.invalidField("price") }
        return try PriceReportPayload(gtin: gtin, storeID: store.id, price: price, isOffer: isOffer,
                                      validUntil: isOffer && includesValidity ? PriceReportValidation.dateString(validUntil) : nil,
                                      observedOn: PriceReportValidation.dateString(now))
    }

    func canSubmit(account: AccountModel) -> Bool {
        account.user != nil && service != nil && !isSending && receipt == nil && (try? payload()) != nil
    }

    func selectStore(_ store: ReportStore) {
        guard store.isActive, !isSending else { return }
        selectedStore = store
        if failure == .invalidField("store_id") { failure = nil }
    }

    /// Server-side search for active stores; only the newest search may change the results.
    func searchStores() async {
        storeSearchGeneration += 1
        let generation = storeSearchGeneration
        guard let service else {
            storeResults = []
            storeMessage = "Im Demo-Modus sind keine echten aktiven Filialen verfügbar. Eine Meldung kann nicht gesendet werden."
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
            let found = try await service.searchActiveStores(matching: query)
            guard generation == storeSearchGeneration, !Task.isCancelled else { return }
            storeResults = found.filter(\.isActive)
            if storeResults.isEmpty {
                storeMessage = "Keine aktive Filiale gefunden. Versuche es mit Ort, Postleitzahl oder Marktname."
            }
        } catch {
            guard generation == storeSearchGeneration, !Task.isCancelled, !(error is CancellationError) else { return }
            storeResults = []
            storeMessage = "Filialen konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut."
        }
    }

    func submit(account: AccountModel) async {
        guard !isSending, receipt == nil else { return }
        failure = nil
        guard account.user != nil else { failure = .loginRequired; return }
        guard let service else { failure = .unavailable; return }
        isSending = true
        defer { isSending = false }
        do {
            let input = try payload()
            let result = try await service.submit(input)
            // A receipt is separate from the catalog and its ranked observations.
            guard result.status == "unverified", !result.isVerified else { throw PriceReportFailure.server }
            submittedPayload = input
            receipt = result
        } catch is CancellationError {
            return
        } catch {
            let failure = error as? PriceReportFailure ?? (error is URLError ? .network : .server)
            self.failure = failure
            if failure == .loginRequired { account.requireLogin() }
            if failure == .invalidField("store_id") { selectedStore = nil }
        }
    }
}
