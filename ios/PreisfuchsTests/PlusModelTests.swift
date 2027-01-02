import Foundation
import PreisfuchsData
import Testing
@testable import Preisfuchs

@MainActor
struct PlusModelTests {
    @Test func purchasesAreExplicitlyOptIn() {
        #expect(PlusPurchaseConfiguration.appleKey(info: ["PFRevenueCatAppleKey": "appl_fixture"]) == nil)
        #expect(PlusPurchaseConfiguration.appleKey(info: ["PFPlusPurchaseEnabled": "YES", "PFRevenueCatAppleKey": "test_fixture"]) == nil)
        #expect(PlusPurchaseConfiguration.appleKey(info: ["PFPlusPurchaseEnabled": "YES", "PFRevenueCatAppleKey": "appl_fixture"]) == "appl_fixture")
        let preview = ["PFPlusSandboxPreviewEnabled": "YES", "PFRevenueCatAppleKey": "appl_fixture"]
        #expect(PlusPurchaseConfiguration.appleKey(info: preview) == "appl_fixture")
        #expect(PlusPurchaseConfiguration.appleKey(info: preview.merging(["PFPlusPurchaseEnabled": "YES"]) { _, new in new }) == nil)
    }

    @Test func onlyEligibleFourteenDayFreeTrialsAreOffered() {
        typealias Introduction = PlusOffer.Introduction
        #expect(Introduction(freeTrial: true, days: 14, eligible: true) == .trial)
        #expect(Introduction(freeTrial: true, days: 14, eligible: nil) == .regular)
        #expect(Introduction(freeTrial: true, days: 14, eligible: false) == .regular)
        #expect(Introduction(freeTrial: true, days: 7, eligible: true) == .unsupported)
        #expect(Introduction(freeTrial: false, days: 14, eligible: nil) == .unsupported)
        #expect(Introduction(freeTrial: false, days: 14, eligible: false) == .regular)
    }

    @Test func selectsTheAvailableOfferAndPrefersAnnualByDefault() {
        let year = PlusOffer(term: .year, price: "annual", hasTrial: true)
        let month = PlusOffer(term: .month, price: "monthly", hasTrial: false)
        #expect(PlusOffer.selected(in: [month, year], preferring: nil) == year)
        #expect(PlusOffer.selected(in: [month, year], preferring: .month) == month)
        #expect(PlusOffer.selected(in: [month], preferring: .year) == month)
        #expect(PlusOffer.selected(in: [year], preferring: .month) == year)
        #expect(PlusOffer.selected(in: [], preferring: .year) == nil)
    }

    @Test func onlyHighlightsATrialWhenTheOtherTermHasNone() {
        let year = PlusOffer(term: .year, price: "annual", hasTrial: false)
        let yearWithTrial = PlusOffer(term: .year, price: "annual", hasTrial: true)
        let month = PlusOffer(term: .month, price: "monthly", hasTrial: false)
        let monthWithTrial = PlusOffer(term: .month, price: "monthly", hasTrial: true)
        #expect(monthWithTrial.showsTrialLabel(in: [year, monthWithTrial]))
        #expect(yearWithTrial.showsTrialLabel(in: [yearWithTrial, month]))
        #expect(!year.showsTrialLabel(in: [year, monthWithTrial]))
        #expect(!monthWithTrial.showsTrialLabel(in: [yearWithTrial, monthWithTrial]))
        #expect(!monthWithTrial.showsTrialLabel(in: [monthWithTrial]))
        #expect(!month.showsTrialLabel(in: [year, month]))
    }

    @Test func comparesStoreAmountsInTheSameCurrencyOnly() {
        let year = PlusOffer(term: .year, price: "annual", hasTrial: true, amount: 10, currencyCode: "EUR")
        let month = PlusOffer(term: .month, price: "monthly", hasTrial: false, amount: 1, currencyCode: "EUR")
        let otherCurrency = PlusOffer(term: .month, price: "monthly", hasTrial: false, amount: 1, currencyCode: "USD")
        let cheaperMonth = PlusOffer(term: .month, price: "monthly", hasTrial: false,
                                     amount: Decimal(string: "0.5"), currencyCode: "EUR")
        let missingAmount = PlusOffer(term: .month, price: "1,00 €", hasTrial: false, currencyCode: "EUR")
        let locale = Locale(identifier: "de_DE")

        #expect(year.savingsPercentage(comparedTo: month) == 17)
        #expect(year.savingsPercentage(comparedTo: otherCurrency) == nil)
        #expect(year.savingsPercentage(comparedTo: cheaperMonth) == nil)
        #expect(year.savingsPercentage(comparedTo: missingAmount) == nil)
        #expect(year.savingsPercentage(comparedTo: nil) == nil)
        #expect(year.monthlyEquivalent(locale: locale) == Decimal(0.83).formatted(.currency(code: "EUR").locale(locale)))
        #expect(month.monthlyEquivalent(locale: locale) == nil)
    }

    @Test func confirmationRetryNeverPurchasesAgain() async {
        let account = AccountModel(auth: PlusAuthFixture())
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        let server = PlusServerFixture()
        let store = PlusStoreFixture()
        let model = PlusModel(account: account, server: server, store: store)
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        #expect(model.canBuy)
        await model.buy(store.offer)
        #expect(model.result == .purchaseComplete)
        #expect(model.confirmation == .pending)
        #expect(!model.allowsOfferFeedAd)
        #expect(model.status?.source == "testphase")
        await server.confirmSubscription()
        await model.retryConfirmation()
        #expect(model.confirmation == .confirmed)
        #expect(model.status?.confirmsSubscription == true)
        #expect(!model.allowsOfferFeedAd)
        #expect(store.purchases == 1)
        #expect(store.boundID == account.user?.id)
    }

    @Test func offerFeedOnlyAllowsConfirmedGuest() async {
        let account = AccountModel(auth: PlusAuthFixture(initialState: .guest))
        let model = PlusModel(account: account, server: nil, store: nil)
        #expect(!model.allowsOfferFeedAd)
        await account.observe()
        #expect(model.allowsOfferFeedAd)
        account.requireLogin()
        #expect(!model.allowsOfferFeedAd)
    }

    @Test func offerFeedNeedsSuccessfulFreeStatusInTheCurrentSession() async {
        let account = AccountModel(auth: PlusAuthFixture())
        let server = PlusServerFixture()
        let model = PlusModel(account: account, server: server, store: nil)
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        #expect(!model.allowsOfferFeedAd)
        model.accountChanged()
        await model.refreshAccount()
        #expect(model.allowsOfferFeedAd)
        model.invalidateOfferFeedAdStatus()
        #expect(!model.allowsOfferFeedAd)
        await model.refreshAccount()
        #expect(model.allowsOfferFeedAd)
        await server.grant(until: .distantFuture)
        await model.refreshAccount()
        #expect(!model.allowsOfferFeedAd)
        await server.clearGrant()
        await model.refreshAccount()
        #expect(model.allowsOfferFeedAd)
        await server.rejectStatus()
        await model.refreshAccount()
        #expect(model.status?.active == false)
        #expect(!model.allowsOfferFeedAd)
        account.requireLogin()
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        #expect(!model.allowsOfferFeedAd)
    }

    @Test func accountChangeDuringPurchaseDiscardsServerRefresh() async {
        let account = AccountModel(auth: PlusAuthFixture())
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        let server = PlusServerFixture()
        let store = PlusStoreFixture()
        let model = PlusModel(account: account, server: server, store: store)
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        store.duringPurchase = {
            await account.signOut()
            model.accountChanged()
        }
        await model.buy(store.offer)
        #expect(model.status == nil)
        #expect(model.result == nil)
        #expect(store.purchases == 1)
        #expect(await server.refreshes == 0)
        await model.restore()
        #expect(store.restores == 0)
    }

    @Test func pausedSalesPreventPurchaseButAllowAccountBoundRestore() async {
        let account = AccountModel(auth: PlusAuthFixture())
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        let server = PlusServerFixture()
        let store = PlusStoreFixture()
        let model = PlusModel(account: account, server: server, store: store)
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        await server.pauseSales()
        await model.buy(store.offer)
        #expect(store.purchases == 0)
        #expect(model.result == .salesPaused)
        #expect(!model.canBuy)
        await model.restore()
        #expect(store.restores == 1)
        #expect(store.boundID == account.user?.id)
        #expect(model.confirmation == .pending)
    }

    @Test func previewRequiresVerifiedSandboxAgainBeforePurchaseAndRestore() async {
        let account = AccountModel(auth: PlusAuthFixture())
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        let server = PlusServerFixture()
        let store = PlusStoreFixture()
        var verified = false
        let model = PlusModel(account: account, server: server, store: store, verifySandbox: { verified })
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        #expect(!model.canBuy)
        #expect(model.offers.isEmpty)
        #expect(model.result == .sandboxUnavailable)
        await model.restore()
        #expect(store.restores == 0)
        verified = true
        await model.refreshAccount(loadOffers: true)
        #expect(model.canBuy)
        verified = false
        await model.buy(store.offer)
        #expect(store.purchases == 0)
        #expect(model.result == .sandboxUnavailable)
        #expect(await server.refreshes == 0)
    }

    @Test func sandboxPurchaseWorksDuringFreePhaseWithoutRequestingProductionEntitlement() async {
        let account = AccountModel(auth: PlusAuthFixture())
        let server = PlusServerFixture()
        await server.pauseSales()
        await server.openFreePhase()
        let store = PlusStoreFixture()
        let model = PlusModel(account: account, server: server, store: store, verifySandbox: { true })
        #expect(!model.showsOpenPhase)
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        #expect(model.showsOpenPhase)
        #expect(model.canBuy)
        await model.buy(store.offer)
        #expect(store.purchases == 1)
        #expect(model.result == .purchaseComplete)
        #expect(model.confirmation == .idle)
        #expect(model.status?.source == "testphase")
        #expect(!model.canBuy)
        await model.restore()
        #expect(store.restores == 1)
        #expect(model.result == .restoreComplete)
        #expect(model.confirmation == .idle)
        #expect(await server.refreshes == 0)
    }

    @Test func freeReleaseLoadsPersonalGrantAndEndDateWithoutStore() async {
        let account = AccountModel(auth: PlusAuthFixture())
        let server = PlusServerFixture()
        let end = Date(timeIntervalSince1970: 1_900_000_000)
        await server.grant(until: end)
        let model = PlusModel(account: account, server: server, store: nil)
        _ = await account.signInWithApple(idToken: "fixture", rawNonce: "fixture")
        model.accountChanged()
        await model.refreshAccount(loadOffers: true)
        #expect(model.status == PlusStatus(active: true, source: "freigabe", until: end))
        #expect(!model.showsOpenPhase)
        #expect(!model.storeConfigured)
        #expect(!model.canBuy)
        #expect(model.offers.isEmpty)
        await model.restore()
        #expect(await server.refreshes == 0)
        await account.signOut()
        model.accountChanged()
        #expect(model.status == nil)
    }

    @Test func refreshUsesMatchingAccountTokenAndExistingServerContract() async throws {
        let account = UUID()
        let config = try #require(AppConfig(info: ["PFSupabaseHost": "example.org", "PFSupabaseAnonKey": "public-fixture"]))
        let service = SupabasePlusService(config: config, session: {
            PriceReportSession(accessToken: "user-fixture", email: nil, isAnonymous: false, userID: account)
        }, transport: { request in
            #expect(request.httpMethod == "POST")
            #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer user-fixture")
            #expect(request.value(forHTTPHeaderField: "apikey") == "public-fixture")
            #expect(request.httpBody == Data("{}".utf8))
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            if request.url?.path == "/rest/v1/rpc/plus_purchase_enabled" {
                return (Data("false".utf8), response)
            }
            #expect(request.url?.path == "/functions/v1/plus-refresh")
            return (Data(#"{"active":true,"source":"abo","until":"2027-01-15T12:00:00.123+00:00"}"#.utf8), response)
        })
        let status = try await service.status(for: account, refresh: true)
        #expect(status.confirmsSubscription)
        #expect(status.until != nil)
        #expect(try await service.purchaseEnabled(for: account) == false)
        await #expect(throws: PlusPurchaseError.accountChanged) { try await service.status(for: UUID(), refresh: true) }
    }
}

private struct PlusAuthFixture: AuthClient {
    let user = AuthUser(id: UUID(), email: "tester@example.org")
    var initialState: AccountSessionState? = nil

    func sendEmailCode(to email: String) async throws {}
    func signInWithPassword(email: String, password: String) async throws -> AuthUser { throw AuthFailure.network }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser { user }
    func signInWithBrowser(_ provider: SocialProvider,
                           launch: @escaping @MainActor @Sendable (URL) async throws -> URL) async throws -> AuthUser { user }
    func signOut() async throws {}
    func deleteAccount() async throws {}
    func authStateStream() -> AsyncStream<AccountSessionState> {
        AsyncStream { stream in
            if let initialState { stream.yield(initialState) }
            stream.finish()
        }
    }
}

private actor PlusServerFixture: PlusStatusServing {
    private(set) var refreshes = 0
    private var subscribed = false
    private var salesEnabled = true
    private var freePhase = false
    private var grantUntil: Date?
    private var rejectsStatus = false

    func verifySession(for accountID: UUID) async throws {}
    func purchaseEnabled(for accountID: UUID) async throws -> Bool { salesEnabled }
    func confirmSubscription() { subscribed = true }
    func pauseSales() { salesEnabled = false }
    func openFreePhase() { freePhase = true }
    func grant(until end: Date) { grantUntil = end }
    func clearGrant() { grantUntil = nil }
    func rejectStatus() { rejectsStatus = true }

    func status(for accountID: UUID, refresh: Bool) async throws -> PlusStatus {
        if rejectsStatus { throw URLError(.notConnectedToInternet) }
        if refresh { refreshes += 1 }
        if let grantUntil { return PlusStatus(active: true, source: "freigabe", until: grantUntil) }
        if subscribed { return PlusStatus(active: true, source: "abo", until: nil) }
        return refresh || freePhase ? PlusStatus(active: true, source: "testphase", until: nil)
            : PlusStatus(active: false, source: nil, until: nil)
    }
}

@MainActor
private final class PlusStoreFixture: PlusPurchasing {
    let offer = PlusOffer(term: .month, price: "€2.99", hasTrial: false)
    private(set) var purchases = 0
    private(set) var restores = 0
    private(set) var boundID: UUID?
    var duringPurchase: (() async -> Void)?

    func signIn(as id: UUID) async throws { boundID = id }
    func signOut() async throws { boundID = nil }
    func offers() async throws -> [PlusOffer] { [offer] }

    func purchase(_ offer: PlusOffer) async throws -> Bool {
        purchases += 1
        await duringPurchase?()
        return true
    }

    func restore() async throws -> Bool {
        restores += 1
        return true
    }
}
