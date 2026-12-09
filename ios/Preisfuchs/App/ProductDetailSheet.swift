import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct ProductDetailSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @State private var selectedPrice: PriceObservation?
    @State private var feedbackRequest: ProductFeedbackRequest?

    private var prices: [PriceObservation] { product.comparisonPrices() }
    private var isBasic: Bool { BasicProduct.isBasic(product) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    DataNotice(model: model)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    productHeading
                    VStack(alignment: .leading, spacing: 8) {
                        PriceReportButton(model: model)
                        // Viele Preise auf einmal: ganzer Bon (docs/KASSENBON.md).
                        ReceiptScanButton(model: model)
                    }
                    Text("Preise je Markt")
                        .font(.title3.bold())
                        .accessibilityAddTraits(.isHeader)
                    if prices.isEmpty {
                        Label("Noch kein vergleichbarer Preis beobachtet", systemImage: "tag")
                            .foregroundStyle(AppColors.inkSecondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(14)
                            .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 14))
                    } else {
                        LazyVStack(spacing: 10) {
                            ForEach(prices) { price in
                                MarketObservationRow(price: price, isCheapest: price.price == prices.first?.price) {
                                    selectedPrice = price
                                } reportOfferEnded: {
                                    feedbackRequest = ProductFeedbackRequest(kind: .offerEnded, price: price)
                                }
                            }
                        }
                        .accessibilityIdentifier("product.priceList")
                    }
                    Text(isBasic
                         ? "Je Markt das günstigste passende Angebot, umgerechnet auf \(product.packageSize). Preise können je Filiale abweichen."
                         : "Je Markt zählt die neueste passende Beobachtung. Preise können je Filiale abweichen.")
                        .font(.caption).foregroundStyle(AppColors.inkSecondary)
                    // Gleiches Produkt in anderen Packungen; Basics fassen Größen schon selbst zusammen.
                    if !isBasic {
                        OtherSizesSection(model: model, product: product)
                    }
                    if let match = model.priceAlarms.matches[product.id] {
                        PriceAlarmBadge(observation: match)
                    }
                    PriceHistorySection(model: model, product: product)
                    if model.priceAlerts.isAvailable {
                        // Preisalarm im Konto (docs/PREISALARME.md), auch für Basics.
                        PriceAlertButton(model: model, product: product)
                    }
                    // Alter Alarm nur auf diesem Gerät: im Demo-Modus, und solange einer gespeichert ist
                    // (zum Ansehen und Löschen). Er prüft nur geladene Artikel; Basics bekommen darum keinen.
                    if !isBasic && (!model.priceAlerts.isAvailable || model.priceAlarms.alarms[product.id] != nil) {
                        PriceAlarmSection(model: model, product: product)
                    }
                    ProductFeedbackButton {
                        feedbackRequest = ProductFeedbackRequest(kind: .price, price: nil)
                    }
                    ProductImageCredit(product: product)
                }
                .padding()
                .frame(maxWidth: 620)
                .frame(maxWidth: .infinity)
            }
            .korbloScreen()
            .sheet(item: $feedbackRequest) { request in
                ProductFeedbackSheet(account: model.account, service: model.feedbackService,
                                     product: product, request: request)
                    .presentationDragIndicator(.visible)
            }
            .navigationTitle("Produkt")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Schließen") { dismiss() }
                        // Eindeutig für UI-Tests: Hinter dem Blatt (Höhe 0,6) bleibt z. B. der Schließen-Knopf
                        // der aktiven Suchleiste (iOS 26, deutsche System-Texte) im Baum.
                        .accessibilityIdentifier("product.close")
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button { model.toggleShopping(product) } label: {
                    Label(model.shoppingIDs.contains(product.id) ? "Von der Liste entfernen" : "Auf die Liste", systemImage: model.shoppingIDs.contains(product.id) ? "checkmark.circle" : "plus.circle")
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.borderedProminent)
                .tint(AppColors.action)
                .padding()
                .background(.regularMaterial)
                .accessibilityIdentifier("product.listAction")
            }
        }
        .sheet(item: $selectedPrice) { price in
            PriceDetailsSheet(price: price)
        }
    }

    private var productHeading: some View {
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 16))

        return layout {
            ProductImage(url: product.imageURL, category: product.category, size: 96)
            VStack(alignment: .leading, spacing: 6) {
                Text(product.category)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppColors.accent)
                Text(product.name)
                    .font(.title2.bold())
                    .accessibilityAddTraits(.isHeader)
                if !product.packageSize.isEmpty {
                    Text(product.packageSize)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .foregroundStyle(AppColors.ink)
        .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct MarketObservationRow: View {
    let price: PriceObservation
    let isCheapest: Bool
    let showDetails: () -> Void
    let reportOfferEnded: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if isCheapest {
                Label("Günstigste Beobachtung", systemImage: "tag")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppColors.savings)
            }
            HStack(alignment: .top, spacing: 2) {
                PriceObservationRow(price: price)
                    .frame(maxWidth: .infinity)
                Button(action: showDetails) {
                    Image(systemName: "info.circle")
                        .font(.body)
                        .frame(minWidth: 44, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .foregroundStyle(AppColors.accent)
                .accessibilityLabel("Details zu diesem Preis: \(price.marketName), \(PriceFormatting.euro(price.price))")
                .accessibilityIdentifier("observation.\(price.id).details")
            }
            if let validity = PriceFormatting.validityText(price.validUntil) {
                Text(validity).font(.caption)
            }
            if price.isOfferPrice {
                Button(action: reportOfferEnded) {
                    Label("Angebot vorbei? Melden", systemImage: "flag")
                        .font(.caption.weight(.semibold))
                        .frame(minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .foregroundStyle(AppColors.accent)
                .accessibilityLabel("Angebot bei \(price.marketName) ist vorbei? Melden")
                .accessibilityIdentifier("observation.\(price.id).offerEnded")
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isCheapest ? AppColors.soft : AppColors.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("observation.\(price.id)")
    }
}
