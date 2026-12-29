import Foundation
import RevenueCat

enum PlusPurchaseConfiguration {
    static func appleKey(info: [String: Any]) -> String? {
        guard (info["PFPlusPurchaseEnabled"] as? String)?.uppercased() == "YES",
              let key = info["PFRevenueCatAppleKey"] as? String,
              key.hasPrefix("appl_"), key.count > 5 else { return nil }
        return key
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
    var id: String { term.rawValue }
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
    private var packages: [String: Package] = [:]

    init(apiKey: String) { self.apiKey = apiKey }

    func signIn(as id: UUID) async throws {
        let userID = id.uuidString.lowercased()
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
            offers.append(PlusOffer(term: term, price: price, hasTrial: introduction == .trial))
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
