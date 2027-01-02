#if DEBUG && targetEnvironment(simulator)
import Foundation

struct PaywallStatusFixture: PlusStatusServing {
    let salesEnabled: Bool

    func verifySession(for accountID: UUID) async throws {}
    func purchaseEnabled(for accountID: UUID) async throws -> Bool { salesEnabled }

    func status(for accountID: UUID, refresh: Bool) async throws -> PlusStatus {
        PlusStatus(active: false, source: nil, until: nil)
    }
}

@MainActor
final class PaywallStoreFixture: PlusPurchasing {
    let trialTerm: PlusOffer.Term

    init(trialTerm: PlusOffer.Term) { self.trialTerm = trialTerm }

    func signIn(as id: UUID) async throws {}
    func signOut() async throws {}

    func offers() async throws -> [PlusOffer] {
        let locale = Locale(identifier: "de_DE")
        let monthly = Decimal(string: "0.99")!
        let annual = Decimal(string: "9.99")!
        return [
            PlusOffer(term: .month, price: monthly.formatted(.currency(code: "EUR").locale(locale)),
                      hasTrial: trialTerm == .month, amount: monthly, currencyCode: "EUR"),
            PlusOffer(term: .year, price: annual.formatted(.currency(code: "EUR").locale(locale)),
                      hasTrial: trialTerm == .year, amount: annual, currencyCode: "EUR"),
        ]
    }

    func purchase(_ offer: PlusOffer) async throws -> Bool { throw PlusPurchaseError.unavailable }
    func restore() async throws -> Bool { throw PlusPurchaseError.unavailable }
}
#endif
