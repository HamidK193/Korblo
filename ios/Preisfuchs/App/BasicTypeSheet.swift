import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Günstigstes Angebot je Markt für einen Produkttyp („Basic“), verglichen je Referenzmenge.
/// Ohne Quellenangabe am Preis (Betreiberentscheidung 08.12.2026); das Datum bleibt sichtbar.
@MainActor
struct BasicTypeSheet: View {
    let model: PriceListModel
    let summary: BasicSummary
    @Environment(\.dismiss) private var dismiss
    @State private var offers: [BasicOffer] = []
    @State private var isLoading = true
    @State private var failed = false
    @State private var attempt = 0

    private var bestPrice: Decimal? { offers.first?.comparablePrice }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(summary.basicName)
                            .font(.title2.bold())
                            .accessibilityAddTraits(.isHeader)
                        Text("Günstigstes Angebot je Markt, verglichen \(summary.referenceLabel)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    content
                    Text("Preise sind Beobachtungen und können je Filiale abweichen. Vergleichspreise sind auf die genannte Menge umgerechnet.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .padding()
                .frame(maxWidth: 620)
                .frame(maxWidth: .infinity)
            }
            .foregroundStyle(AppColors.ink)
            .background(AppColors.paper)
            // Der volle Typname steht umbrechend als Überschrift im Inhalt.
            .navigationTitle("Basics")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Schließen") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) { listAction }
        }
        .task(id: attempt) { await load() }
    }

    @ViewBuilder
    private var content: some View {
        if isLoading {
            ProgressView("Angebote werden geladen …")
                .frame(maxWidth: .infinity, minHeight: 120)
        } else if failed {
            VStack(alignment: .leading, spacing: 8) {
                Text("Die Angebote konnten gerade nicht geladen werden.")
                    .font(.subheadline)
                Button("Erneut versuchen") { attempt += 1 }
                    .frame(minHeight: 44)
                    .foregroundStyle(AppColors.accent)
            }
        } else if offers.isEmpty {
            Label("Derzeit kein aktuelles Angebot beobachtet", systemImage: "tag")
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 14))
        } else {
            LazyVStack(spacing: 10) {
                ForEach(offers) { offer in
                    BasicOfferRow(offer: offer, isBest: bestPrice != nil && offer.comparablePrice == bestPrice)
                }
            }
            .accessibilityIdentifier("basic.offers")
        }
    }

    /// „Auf die Liste“ nutzt das bestehende Listenmodell: nur wenn der Artikel des
    /// günstigsten Angebots bereits als Produkt geladen ist.
    @ViewBuilder
    private var listAction: some View {
        if let best = offers.first, let product = model.product(forArticle: best.articleId) {
            let isInList = model.shoppingIDs.contains(product.id)
            Button { model.toggleShopping(product) } label: {
                Label(isInList ? "Von der Liste entfernen" : "Günstigstes auf die Liste",
                      systemImage: isInList ? "checkmark.circle" : "plus.circle")
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
            .accessibilityHint("\(product.name) bei \(best.retailerName)")
            .accessibilityIdentifier("basic.listAction")
            .padding()
            .background(.regularMaterial)
        }
    }

    private func load() async {
        isLoading = true
        failed = false
        do {
            let loaded = try await model.loadBasicOffers(type: summary.basicType)
            try Task.checkCancellation()
            offers = loaded
            isLoading = false
        } catch {
            guard !Task.isCancelled else { return }
            failed = true
            isLoading = false
        }
    }
}

private struct BasicOfferRow: View {
    let offer: BasicOffer
    let isBest: Bool
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var articleText: String {
        [offer.displayName, offer.packageLabel].compactMap { $0 }.joined(separator: " · ")
    }

    private var accessibilityText: String {
        var parts: [String] = []
        if isBest { parts.append("Günstigster Vergleichspreis") }
        parts.append(offer.retailerName)
        parts.append(articleText)
        if let comparable = offer.comparablePrice {
            parts.append("\(PriceFormatting.euro(comparable)) \(offer.referenceLabel)")
        }
        parts.append("Packung \(PriceFormatting.euro(offer.price))")
        if let regular = offer.strikethroughPrice { parts.append("statt \(PriceFormatting.euro(regular))") }
        if offer.offerType == "sale" { parts.append("Angebot") }
        if let app = offer.appRequirementText { parts.append(app) }
        if let validity = PriceFormatting.validityText(offer.validUntil) { parts.append(validity) }
        parts.append("Stand \(PriceFormatting.date(offer.observedAt))")
        if offer.isStale(at: .now) { parts.append("möglicherweise veraltet") }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        let isAccessibilitySize = dynamicTypeSize.isAccessibilitySize
        let layout = isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))

        VStack(alignment: .leading, spacing: 8) {
            if isBest {
                Label("Günstigster Vergleichspreis", systemImage: "tag")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppColors.savings)
            }
            layout {
                VStack(alignment: .leading, spacing: 4) {
                    Text(offer.retailerName)
                        .font(.headline)
                    Text(articleText)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    if offer.offerType == "sale" {
                        Text("Angebot")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppColors.accent)
                    }
                    if let app = offer.appRequirementText {
                        Text(app)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppColors.accent)
                    }
                    if let validity = PriceFormatting.validityText(offer.validUntil) {
                        Text(validity).font(.caption)
                    }
                    Text("Stand: \(PriceFormatting.date(offer.observedAt))")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    if offer.isStale(at: .now) {
                        Label("möglicherweise veraltet", systemImage: "clock.badge.exclamationmark")
                            .font(.caption)
                            .foregroundStyle(.orange)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: isAccessibilitySize ? .leading : .trailing, spacing: 3) {
                    if let comparable = offer.comparablePrice {
                        Text(PriceFormatting.euro(comparable))
                            .font(.title3.bold().monospacedDigit())
                            .foregroundStyle(isBest ? AppColors.savings : AppColors.ink)
                            .fixedSize(horizontal: true, vertical: false)
                        Text(offer.referenceLabel)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    HStack(spacing: 4) {
                        Text("Packung \(PriceFormatting.euro(offer.price))")
                        if let regular = offer.strikethroughPrice {
                            Text(PriceFormatting.euro(regular))
                                .strikethrough()
                                .foregroundStyle(.secondary)
                        }
                    }
                    .font(.caption.monospacedDigit())
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isBest ? AppColors.soft : AppColors.paper, in: RoundedRectangle(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(isBest ? AppColors.savings : AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
        .accessibilityIdentifier("basic.offer.\(offer.id.uuidString)")
    }
}
