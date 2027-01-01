import Foundation
import Observation

@MainActor
@Observable
final class PlusModel {
    enum Result: Equatable {
        case purchaseComplete, restoreComplete, nothingToRestore, salesPaused, storeUnavailable, storePending, otherAccount
        case sandboxUnavailable
    }

    enum Confirmation: Equatable { case idle, checking, confirmed, pending }

    let account: AccountModel
    private let server: (any PlusStatusServing)?
    private let store: (any PlusPurchasing)?
    private let defaults: UserDefaults
    private let verifySandbox: (@MainActor () async -> Bool)?
    private var shownAccount: UUID?
    private var needsAccountUpdate = false
    private var needsOffers = false
    private var needsOfferFeedAdRefresh = false
    private(set) var status: PlusStatus?
    private(set) var salesEnabled = false
    private(set) var offers: [PlusOffer] = []
    private(set) var result: Result?
    private(set) var confirmation = Confirmation.idle
    private(set) var isWorking = false
    /// Für den Angebotsfeed zählt nur ein erfolgreicher Statusabruf in derselben Kontositzung.
    private var verifiedStatusRevision: Int?
    private var offerFeedAdGeneration = 0

    var storeConfigured: Bool { store != nil && server != nil }
    var isSandboxPreview: Bool { verifySandbox != nil }
    var showsOpenPhase: Bool {
        status?.active == true && status?.source == "testphase"
    }
    var canBuy: Bool {
        guard storeConfigured, salesEnabled, activeAccount != nil, shownAccount == activeAccount,
              confirmation == .idle, result != .storePending else { return false }
        if isSandboxPreview {
            return status != nil && result != .purchaseComplete && result != .restoreComplete
        }
        return status?.active == false
    }
    var activeAccount: UUID? { account.user?.id }
    var allowsOfferFeedAd: Bool {
        guard account.hasResolvedSession, !account.isWorking, !isSandboxPreview else { return false }
        guard let activeAccount else { return true }
        return shownAccount == activeAccount && !isWorking
            && verifiedStatusRevision == account.sessionRevision
            && confirmation != .pending && confirmation != .checking && result != .storePending
            && status == PlusStatus(active: false, source: nil, until: nil)
    }

    init(account: AccountModel, server: (any PlusStatusServing)?, store: (any PlusPurchasing)?,
         defaults: UserDefaults = .standard, verifySandbox: (@MainActor () async -> Bool)? = nil) {
        self.account = account
        self.server = server
        self.store = store
        self.defaults = defaults
        self.verifySandbox = verifySandbox
    }

    /// Löscht die Ansicht sofort. Der SDK-Wechsel wartet, bis ein laufender Store-Dialog beendet ist.
    func accountChanged() {
        guard shownAccount != activeAccount else { return }
        shownAccount = activeAccount
        invalidateOfferFeedAdStatus()
        status = nil
        salesEnabled = false
        offers = []
        result = nil
        let pending = !isSandboxPreview && activeAccount.map { defaults.bool(forKey: pendingKey($0)) } == true
        confirmation = pending ? .pending : .idle
        needsAccountUpdate = true
        if !isWorking { Task { await refreshAccount() } }
    }

    func invalidateOfferFeedAdStatus() {
        offerFeedAdGeneration += 1
        needsOfferFeedAdRefresh = false
        verifiedStatusRevision = nil
    }

    func refreshOfferFeedAdStatus() {
        guard activeAccount != nil, server != nil else { return }
        invalidateOfferFeedAdStatus()
        needsOfferFeedAdRefresh = true
        if !isWorking { Task { await refreshAccount() } }
    }

    func refreshAccount(loadOffers: Bool = false) async {
        needsOffers = needsOffers || loadOffers
        guard !isWorking, let server else { return }
        let loadOffers = needsOffers
        needsOffers = false
        needsOfferFeedAdRefresh = false
        let id = activeAccount
        let revision = account.sessionRevision
        let adGeneration = offerFeedAdGeneration
        let resetStore = needsAccountUpdate
        needsAccountUpdate = false
        isWorking = true
        verifiedStatusRevision = nil
        defer { finishOperation() }
        if resetStore { try? await store?.signOut() }
        guard let id, activeAccount == id else { return }
        do {
            let current = try await server.status(for: id, refresh: false)
            guard activeAccount == id else { return }
            status = current
            if adGeneration == offerFeedAdGeneration { verifiedStatusRevision = revision }
            if !isSandboxPreview, current.confirmsSubscription {
                defaults.removeObject(forKey: pendingKey(id))
                if confirmation == .pending { confirmation = .confirmed }
            }
            if loadOffers, result == .storeUnavailable || result == .salesPaused || result == .sandboxUnavailable {
                result = nil
            }
            if loadOffers, storeConfigured {
                salesEnabled = false
                let enabled = await salesAllowed(for: id, server: server)
                guard activeAccount == id else { return }
                salesEnabled = enabled
                if !enabled {
                    offers = []
                    if isSandboxPreview { result = .sandboxUnavailable }
                    else if !current.active && confirmation == .idle { result = .salesPaused }
                }
            }
            if loadOffers, canBuy, let store {
                try await bindStore(store, to: id, server: server)
                let available = try await store.offers()
                guard activeAccount == id else { return }
                offers = available
                if available.isEmpty { result = .storeUnavailable }
            }
        } catch {
            guard activeAccount == id else { return }
            offers = []
            if loadOffers { result = .storeUnavailable }
        }
    }

    func buy(_ offer: PlusOffer) async {
        guard canBuy, offers.contains(offer) else { return }
        await storeAction(checkSales: true) { store in try await store.purchase(offer) ? .purchaseComplete : nil }
    }

    func restore() async {
        guard storeConfigured, shownAccount == activeAccount else { return }
        await storeAction(checkSales: isSandboxPreview) { store in
            try await store.restore() ? .restoreComplete : .nothingToRestore
        }
    }

    func retryConfirmation() async {
        guard !isSandboxPreview, !isWorking, confirmation == .pending, let id = activeAccount, let server else { return }
        isWorking = true
        defer { finishOperation() }
        await confirm(id: id, server: server)
    }

    private func storeAction(checkSales: Bool = false,
                             _ action: @MainActor (any PlusPurchasing) async throws -> Result?) async {
        guard !isWorking, let id = activeAccount, let store, let server else { return }
        isWorking = true
        result = nil
        defer { finishOperation() }
        do {
            if checkSales, !(await salesStillEnabled(id: id, server: server)) { return }
            try await bindStore(store, to: id, server: server)
            if checkSales, !(await salesStillEnabled(id: id, server: server)) { return }
            let outcome = try await action(store)
            guard activeAccount == id else { return }
            result = outcome
            guard !isSandboxPreview else { return }
            if outcome == .purchaseComplete || outcome == .restoreComplete {
                defaults.set(true, forKey: pendingKey(id))
            }
            if outcome != nil { await confirm(id: id, server: server) }
        } catch {
            guard activeAccount == id else { return }
            switch error as? PlusPurchaseError {
            case .awaitingStore: result = .storePending
            case .belongsToAnotherAccount: result = .otherAccount
            default: result = .storeUnavailable
            }
        }
    }

    private func salesStillEnabled(id: UUID, server: any PlusStatusServing) async -> Bool {
        let enabled = await salesAllowed(for: id, server: server)
        guard activeAccount == id else { return false }
        salesEnabled = enabled
        if !enabled {
            offers = []
            result = isSandboxPreview ? .sandboxUnavailable : .salesPaused
        }
        return enabled
    }

    private func salesAllowed(for id: UUID, server: any PlusStatusServing) async -> Bool {
        if let verifySandbox { return await verifySandbox() }
        return (try? await server.purchaseEnabled(for: id)) == true
    }

    private func bindStore(_ store: any PlusPurchasing, to id: UUID, server: any PlusStatusServing) async throws {
        try await server.verifySession(for: id)
        guard activeAccount == id else { throw PlusPurchaseError.accountChanged }
        try await store.signIn(as: id)
        guard activeAccount == id else { throw PlusPurchaseError.accountChanged }
        try await server.verifySession(for: id)
        guard activeAccount == id else { throw PlusPurchaseError.accountChanged }
    }

    private func confirm(id: UUID, server: any PlusStatusServing) async {
        let revision = account.sessionRevision
        let adGeneration = offerFeedAdGeneration
        confirmation = .checking
        verifiedStatusRevision = nil
        do {
            let verified = try await server.status(for: id, refresh: true)
            guard activeAccount == id else { return }
            status = verified
            if adGeneration == offerFeedAdGeneration { verifiedStatusRevision = revision }
            if verified.confirmsSubscription { defaults.removeObject(forKey: pendingKey(id)) }
            confirmation = verified.confirmsSubscription ? .confirmed : result == .nothingToRestore ? .idle : .pending
        } catch {
            guard activeAccount == id else { return }
            confirmation = .pending
        }
    }

    private func finishOperation() {
        isWorking = false
        if needsAccountUpdate || needsOffers || needsOfferFeedAdRefresh { Task { await refreshAccount() } }
    }

    private func pendingKey(_ id: UUID) -> String { "korblo.plus.confirmation.\(id.uuidString.lowercased())" }
}
