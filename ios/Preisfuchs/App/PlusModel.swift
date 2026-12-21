import Foundation
import Observation

@MainActor
@Observable
final class PlusModel {
    enum Result: Equatable {
        case purchaseComplete, restoreComplete, nothingToRestore, storeUnavailable, storePending
    }

    enum Confirmation: Equatable { case idle, checking, confirmed, pending }

    let account: AccountModel
    private let server: (any PlusStatusServing)?
    private let store: (any PlusPurchasing)?
    private var shownAccount: UUID?
    private var needsAccountUpdate = false
    private var needsOffers = false
    private(set) var status: PlusStatus?
    private(set) var offers: [PlusOffer] = []
    private(set) var result: Result?
    private(set) var confirmation = Confirmation.idle
    private(set) var isWorking = false

    var storeConfigured: Bool { store != nil && server != nil }
    var canBuy: Bool {
        storeConfigured && activeAccount != nil && shownAccount == activeAccount
            && status?.active == false && confirmation == .idle
            && result != .storePending
    }
    var activeAccount: UUID? { account.user?.id }

    init(account: AccountModel, server: (any PlusStatusServing)?, store: (any PlusPurchasing)?) {
        self.account = account
        self.server = server
        self.store = store
    }

    /// Löscht die Ansicht sofort. Der SDK-Wechsel wartet, bis ein laufender Store-Dialog beendet ist.
    func accountChanged() {
        guard shownAccount != activeAccount else { return }
        shownAccount = activeAccount
        status = nil
        offers = []
        result = nil
        confirmation = .idle
        needsAccountUpdate = true
        if !isWorking { Task { await refreshAccount() } }
    }

    func refreshAccount(loadOffers: Bool = false) async {
        needsOffers = needsOffers || loadOffers
        guard !isWorking, let server else { return }
        let loadOffers = needsOffers
        needsOffers = false
        let id = activeAccount
        let resetStore = needsAccountUpdate
        needsAccountUpdate = false
        isWorking = true
        defer { finishOperation() }
        if resetStore { try? await store?.signOut() }
        guard let id, activeAccount == id else { return }
        do {
            let current = try await server.status(for: id, refresh: false)
            guard activeAccount == id else { return }
            status = current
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
        await storeAction { store in try await store.purchase(offer) ? .purchaseComplete : nil }
    }

    func restore() async {
        guard storeConfigured, shownAccount == activeAccount, let status,
              !status.active || status.confirmsSubscription else { return }
        await storeAction { store in try await store.restore() ? .restoreComplete : .nothingToRestore }
    }

    func retryConfirmation() async {
        guard !isWorking, confirmation == .pending, let id = activeAccount, let server else { return }
        isWorking = true
        defer { finishOperation() }
        await confirm(id: id, server: server)
    }

    private func storeAction(_ action: (any PlusPurchasing) async throws -> Result?) async {
        guard !isWorking, let id = activeAccount, let store, let server else { return }
        isWorking = true
        result = nil
        defer { finishOperation() }
        do {
            try await bindStore(store, to: id, server: server)
            let outcome = try await action(store)
            guard activeAccount == id else { return }
            result = outcome
            if outcome != nil { await confirm(id: id, server: server) }
        } catch {
            guard activeAccount == id else { return }
            result = error as? PlusPurchaseError == .awaitingStore ? .storePending : .storeUnavailable
        }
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
        confirmation = .checking
        do {
            let verified = try await server.status(for: id, refresh: true)
            guard activeAccount == id else { return }
            status = verified
            confirmation = verified.confirmsSubscription ? .confirmed : result == .nothingToRestore ? .idle : .pending
        } catch {
            guard activeAccount == id else { return }
            confirmation = .pending
        }
    }

    private func finishOperation() {
        isWorking = false
        if needsAccountUpdate || needsOffers { Task { await refreshAccount() } }
    }
}
