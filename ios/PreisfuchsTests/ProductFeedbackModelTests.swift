import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Korrektur melden im App-Modell")
@MainActor
struct ProductFeedbackModelTests {
    @Test("Angebotsarten nur bei Angebotspreisen, mit der Beobachtungs-ID des Angebots")
    func offerKinds() async throws {
        let regular = FeedbackTestService()
        let plain = ProductFeedbackModel(service: regular, product: product(offer: false), kind: .price, price: nil)
        #expect(!plain.availableKinds.contains(.offerEnded))

        let model = ProductFeedbackModel(service: regular, product: product(offer: true), kind: .price, price: nil)
        #expect(model.availableKinds.contains(.offerEnded))
        model.kind = .offerEnded
        model.kindChanged()
        let draft = try model.draft()
        #expect(draft.observationID == offerID)
        #expect(draft.retailerName == "Lidl")
        #expect(model.inputProblem == nil)
    }

    @Test("Ohne Inhalt oder Anmeldung wird nichts gesendet; Erfolg zeigt die Bestätigung")
    func gateAndSuccess() async throws {
        let service = FeedbackTestService()
        let model = ProductFeedbackModel(service: service, product: product(offer: false), kind: .other, price: nil)
        let signedIn = AccountModel(auth: FeedbackTestAuth())
        await signedIn.observe()
        #expect(model.inputProblem == .missingContent)
        #expect(!model.canSubmit(account: signedIn))

        model.message = "Bitte Bio-Variante ergänzen"
        let signedOut = AccountModel(auth: nil)
        #expect(!model.canSubmit(account: signedOut))
        await model.submit(account: signedOut)
        #expect(model.failure == .loginRequired)
        #expect(await service.sent == 0)

        #expect(model.canSubmit(account: signedIn))
        await model.submit(account: signedIn)
        #expect(model.receipt?.status == "open")
        await model.submit(account: signedIn)
        #expect(await service.sent == 1)
    }

    @Test("Ungültiger Preis blockiert, Foto zählt als Inhalt")
    func priceAndPhoto() throws {
        let model = ProductFeedbackModel(service: FeedbackTestService(), product: product(offer: false), kind: .price, price: nil)
        model.priceText = "1000"
        #expect(model.inputProblem == .invalidField("suggested_price"))
        model.priceText = ""
        #expect(model.inputProblem == .missingContent)
        model.setPhoto(jpeg: Data([0xFF, 0xD8, 0xFF]))
        #expect(model.inputProblem == nil)
        model.setPhoto(jpeg: nil)
        #expect(model.photo == nil)
    }
}

private let offerID = UUID(uuidString: "1D4AAD3E-D5E6-4A67-9CEB-F698A3B98D13")!

private func product(offer: Bool) -> GroceryProduct {
    let price = PriceObservation(id: offerID.uuidString, retailer: "Lidl", storeLocation: "Deutschland", price: 1.49,
                                 observedAt: Date(), source: "Test", sourceDetail: "Test", confidence: 1,
                                 offerType: offer ? "sale" : nil)
    return GroceryProduct(id: "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8", name: "Butter", category: "Milchprodukte",
                          packageSize: "250 g", symbolName: "basket", prices: [price])
}

private struct FeedbackTestAuth: AuthClient {
    let user = AuthUser(id: UUID(), email: "test@example.org")
    func sendEmailCode(to email: String) async throws {}
    func signInWithPassword(email: String, password: String) async throws -> AuthUser { throw AuthFailure.network }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser { user }
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser { user }
    func signOut() async throws {}
    func deleteAccount() async throws {}
    func authStateStream() -> AsyncStream<AccountSessionState> {
        AsyncStream { continuation in
            continuation.yield(.signedIn(user))
            continuation.finish()
        }
    }
}

private actor FeedbackTestService: ProductFeedbackServicing {
    private(set) var sent = 0

    func send(_ draft: ProductFeedbackDraft, photo: ProductFeedbackPhoto?) async throws -> ProductFeedbackReceipt {
        sent += 1
        return try JSONDecoder().decode(ProductFeedbackReceipt.self, from: Data(#"{"id":"651320b8-c4d8-4c9e-87af-fae0013ce2ca","status":"open","created_at":"2026-12-08T12:00:00Z"}"#.utf8))
    }
}
