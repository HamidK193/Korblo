import Foundation
import RevenueCat
import StoreKit

enum PlusPurchaseConfiguration {
    static func appleKey(info: [String: Any]) -> String? {
        let production = (info["PFPlusPurchaseEnabled"] as? String)?.uppercased() == "YES"
        guard production != sandboxPreview(info: info),
              let key = info["PFRevenueCatAppleKey"] as? String,
              key.hasPrefix("appl_"), key.count > 5 else { return nil }
        return key
    }

    static func sandboxPreview(info: [String: Any]) -> Bool {
        (info["PFPlusSandboxPreviewEnabled"] as? String)?.uppercased() == "YES"
    }

    @MainActor
    static func isVerifiedSandbox() async -> Bool {
        guard case .verified(let transaction)? = try? await AppTransaction.shared else { return false }
        return transaction.bundleID == Bundle.main.bundleIdentifier && transaction.environment == .sandbox
    }
}

enum PlusPurchaseError: Error, Equatable {
    case accountChanged, unavailable, awaitingStore, belongsToAnotherAccount
}

struct PlusOffer: Identifiable, Equatable {
    enum Term: String { case month = "plus_monat", year = "plus_jahr" }

    enum Introduction: Equatable {
        case regular, trial, unsupported

        init(freeTrial: Bool, days: Int, eligible: Bool?) {
            if eligible == false {
                self = .regular
            } else if !freeTrial || days != 14 {
                self = .unsupported
            } else {
                self = eligible == true ? .trial : .regular
            }
        }
    }

    let term: Term
    let price: String
    let hasTrial: Bool
    let amount: Decimal?
    let currencyCode: String?
    var id: String { term.rawValue }

    init(term: Term, price: String, hasTrial: Bool, amount: Decimal? = nil, currencyCode: String? = nil) {
        self.term = term
        self.price = price
        self.hasTrial = hasTrial
        self.amount = amount
        self.currencyCode = currencyCode
    }

    func monthlyEquivalent(locale: Locale) -> String? {
        guard term == .year, let amount, amount > 0, let currencyCode, !currencyCode.isEmpty else { return nil }
        return (amount / 12).formatted(.currency(code: currencyCode).locale(locale))
    }

    func savingsPercentage(comparedTo monthly: PlusOffer?) -> Int? {
        guard term == .year, let monthly, monthly.term == .month,
              let currencyCode, !currencyCode.isEmpty, currencyCode == monthly.currencyCode,
              let amount, amount > 0, let monthlyAmount = monthly.amount, monthlyAmount > 0 else { return nil }
        let yearOfMonthlyPayments = monthlyAmount * 12
        guard amount < yearOfMonthlyPayments else { return nil }
        var savings = (1 - amount / yearOfMonthlyPayments) * 100
        var rounded = Decimal()
        NSDecimalRound(&rounded, &savings, 0, .plain)
        let percent = NSDecimalNumber(decimal: rounded).intValue
        return percent > 0 ? min(percent, 99) : nil
    }

    static func selected(in offers: [Self], preferring term: Term?) -> Self? {
        offers.first { $0.term == term } ?? offers.first { $0.term == .year } ?? offers.first
    }

    func showsTrialLabel(in offers: [Self]) -> Bool {
        hasTrial && offers.contains { $0.term != term && !$0.hasTrial }
    }
}

@MainActor
protocol PlusPurchasing: AnyObject {
    func signIn(as id: UUID) async throws
    func signOut() async throws
    func offers() async throws -> [PlusOffer]
    func purchase(_ offer: PlusOffer) async throws -> Bool
    func restore() async throws -> Bool
}

/// Wird erst nach Prüfung des Supabase-Kontos aufgerufen. `PlusModel` serialisiert alle SDK-Aufrufe.
@MainActor
final class RevenueCatPlusStore: PlusPurchasing {
    private let apiKey: String
    private let sandboxPreview: Bool
    private var packages: [String: Package] = [:]

    init(apiKey: String, sandboxPreview: Bool = false) {
        self.apiKey = apiKey
        self.sandboxPreview = sandboxPreview
    }

    func signIn(as id: UUID) async throws {
        let accountID = id.uuidString.lowercased()
        let userID = sandboxPreview ? "korblo-ios-sandbox-\(accountID)" : accountID
        if !Purchases.isConfigured {
            Purchases.configure(withAPIKey: apiKey, appUserID: userID)
        } else if Purchases.shared.appUserID != userID {
            packages = [:]
            _ = try await Purchases.shared.logIn(userID)
        }
        guard Purchases.shared.appUserID == userID, !Purchases.shared.isAnonymous else {
            throw PlusPurchaseError.accountChanged
        }
    }

    func signOut() async throws {
        packages = [:]
        if Purchases.isConfigured, !Purchases.shared.isAnonymous {
            _ = try await Purchases.shared.logOut()
        }
    }

    func offers() async throws -> [PlusOffer] {
        let client = Purchases.shared
        guard let offering = try await client.offerings().offering(identifier: "standard") else { return [] }
        let choices: [(PlusOffer.Term, Package?)] = [(.month, offering.monthly), (.year, offering.annual)]
        packages = [:]
        var offers: [PlusOffer] = []
        for (term, package) in choices {
            guard let package else { continue }
            let product = package.storeProduct
            let price = product.localizedPriceString
            guard product.productIdentifier == term.rawValue, let period = product.subscriptionPeriod,
                  product.price > 0, !price.isEmpty,
                  period.value == 1, period.unit == (term == .month ? .month : .year) else { continue }
            if product.sk2Product != nil, product.productType != .autoRenewableSubscription { continue }
            if #available(iOS 26.4, *), product.installmentsInfo != nil { continue }
            var introduction = PlusOffer.Introduction.regular
            if let discount = product.introductoryDiscount {
                let eligibility = await client.checkTrialOrIntroDiscountEligibility(product: product)
                introduction = Self.introduction(discount, eligibility: eligibility)
            }
            // StoreKit applies introductions automatically. Skip products that could apply different terms.
            guard introduction != .unsupported else { continue }
            packages[term.rawValue] = package
            offers.append(PlusOffer(term: term, price: price, hasTrial: introduction == .trial,
                                    amount: product.price, currencyCode: product.currencyCode))
        }
        return offers
    }

    /// True bedeutet eine abgeschlossene Store-Transaktion. Über Plus entscheidet der Server.
    func purchase(_ offer: PlusOffer) async throws -> Bool {
        guard let package = packages[offer.id] else { throw PlusPurchaseError.unavailable }
        let result: PurchaseResultData
        do { result = try await Purchases.shared.purchase(package: package) }
        catch { throw Self.storeError(error) }
        if result.userCancelled { return false }
        guard result.transaction != nil else { throw PlusPurchaseError.awaitingStore }
        return true
    }

    /// Entitlement hilft beim Restore-Feedback, schaltet aber keine Funktionen frei.
    func restore() async throws -> Bool {
        do {
            let info = try await Purchases.shared.restorePurchases()
            return info.entitlements["plus"]?.isActive == true
        } catch { throw Self.storeError(error) }
    }

    private static func storeError(_ error: Error) -> Error {
        let sdkError = error as NSError
        guard sdkError.domain == RevenueCat.ErrorCode.errorDomain else { return error }
        switch RevenueCat.ErrorCode(rawValue: sdkError.code) {
        case .paymentPendingError: return PlusPurchaseError.awaitingStore
        case .receiptAlreadyInUseError: return PlusPurchaseError.belongsToAnotherAccount
        default: return error
        }
    }

    private static func introduction(_ discount: StoreProductDiscount,
                                     eligibility: IntroEligibilityStatus) -> PlusOffer.Introduction {
        let period = discount.subscriptionPeriod
        let days = switch period.unit {
        case .day: period.value
        case .week: period.value * 7
        default: 0
        }
        let eligible: Bool? = switch eligibility {
        case .eligible: true
        case .ineligible, .noIntroOfferExists: false
        case .unknown: nil
        @unknown default: nil
        }
        let freeTrial = discount.paymentMode == .freeTrial && discount.price == 0 && discount.numberOfPeriods == 1
        return PlusOffer.Introduction(freeTrial: freeTrial, days: days, eligible: eligible)
    }
}
