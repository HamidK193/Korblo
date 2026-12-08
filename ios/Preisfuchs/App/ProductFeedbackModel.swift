import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain

@MainActor
@Observable
final class ProductFeedbackModel {
    private let service: (any ProductFeedbackServicing)?
    let product: GroceryProduct
    /// Market prices of this product the report can refer to.
    let prices: [PriceObservation]
    var kind: ProductFeedbackKind
    var selectedPriceID: String?
    var message = ""
    var suggestedText = ""
    var priceText = ""
    var offerEnd = Calendar.preisfuchs.startOfDay(for: .now)
    var isPreparingPhoto = false
    private(set) var photo: ProductFeedbackPhoto?
    private(set) var isSending = false
    private(set) var failure: ProductFeedbackFailure?
    private(set) var receipt: ProductFeedbackReceipt?

    init(service: (any ProductFeedbackServicing)?, product: GroceryProduct,
         kind: ProductFeedbackKind, price: PriceObservation?) {
        self.service = service
        self.product = product
        var prices = product.comparisonPrices()
        if let price, !prices.contains(where: { $0.id == price.id }) { prices.append(price) }
        self.prices = prices
        self.kind = kind
        self.selectedPriceID = price?.id
    }

    var offerPrices: [PriceObservation] { prices.filter(\.isOfferPrice) }

    /// Offer kinds only appear when the product has an offer price.
    var availableKinds: [ProductFeedbackKind] {
        ProductFeedbackKind.allCases.filter { !$0.needsOffer || !offerPrices.isEmpty }
    }

    /// Price and offer reports refer to one market price.
    var usesPrice: Bool { kind == .price || kind.needsOffer }
    var selectablePrices: [PriceObservation] { kind.needsOffer ? offerPrices : prices }
    var selectedPrice: PriceObservation? { selectablePrices.first { $0.id == selectedPriceID } }

    func kindChanged() {
        if selectedPriceID != nil, selectedPrice == nil { selectedPriceID = nil }
        if kind.needsOffer, selectedPriceID == nil, offerPrices.count == 1 { selectedPriceID = offerPrices[0].id }
        failure = nil
    }

    func draft() throws -> ProductFeedbackDraft {
        var suggestedPrice: Decimal?
        if kind == .price, !priceText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            guard let value = ProductFeedbackValidation.price(priceText) else {
                throw ProductFeedbackFailure.invalidField("suggested_price")
            }
            suggestedPrice = value
        }
        let price = usesPrice ? selectedPrice : nil
        return ProductFeedbackDraft(
            kind: kind,
            productRef: product.id,
            productName: product.name,
            articleID: UUID(uuidString: product.id),
            observationID: price.flatMap { UUID(uuidString: $0.id) },
            retailerName: price?.retailer,
            message: message,
            suggestedText: kind.suggestionLabel == nil ? nil : suggestedText,
            suggestedPrice: suggestedPrice,
            suggestedDate: kind == .offerEndDate ? PriceReportValidation.dateString(offerEnd) : nil
        )
    }

    /// First problem with the current input, nil when it can be sent.
    var inputProblem: ProductFeedbackFailure? {
        do {
            try draft().validate(hasPhoto: photo != nil)
            return nil
        } catch {
            return error as? ProductFeedbackFailure ?? .server
        }
    }

    func canSubmit(account: AccountModel) -> Bool {
        account.user != nil && service != nil && !isSending && !isPreparingPhoto && receipt == nil && inputProblem == nil
    }

    /// Takes an already re-encoded JPEG; nil removes the photo.
    func setPhoto(jpeg: Data?) {
        failure = nil
        guard let jpeg else { photo = nil; return }
        do {
            photo = try ProductFeedbackPhoto(data: jpeg, contentType: "image/jpeg")
        } catch {
            photo = nil
            failure = error as? ProductFeedbackFailure ?? .invalidField("photo")
        }
    }

    func photoFailed() {
        photo = nil
        failure = .invalidField("photo")
    }

    func submit(account: AccountModel) async {
        guard !isSending, receipt == nil else { return }
        failure = nil
        guard account.user != nil else { failure = .loginRequired; return }
        guard let service else { failure = .unavailable; return }
        isSending = true
        defer { isSending = false }
        do {
            let input = try draft()
            receipt = try await service.send(input, photo: photo)
        } catch is CancellationError {
            return
        } catch {
            let failure = error as? ProductFeedbackFailure ?? (error is URLError ? .network : .server)
            self.failure = failure
            if failure == .loginRequired { account.requireLogin() }
        }
    }
}
