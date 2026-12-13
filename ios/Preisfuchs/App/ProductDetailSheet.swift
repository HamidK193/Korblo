import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Produktseite als großes Blatt nach dem Konzept „Markt“ (Android: mobile/src/app/produkt/[id].tsx):
/// runde Knöpfe oben, großes Bild, Name und Packung, Karte „Günstigster Preis“ in Butter, „Preise je Markt“,
/// danach Preisverlauf, Preisalarm, andere Größen, Produktinfos, Meldungen und ähnliche Produkte.
/// Unten fest der Knopf für den Korb.
struct ProductDetailSheet: View {
    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.dismiss) private var dismiss
    @State private var selectedPrice: PriceObservation?
    @State private var feedbackRequest: ProductFeedbackRequest?
    @State private var similar: [GroceryProduct] = []
    @State private var priceLevel: ProductPriceLevel?

    private var isBasic: Bool { BasicProduct.isBasic(product) }
    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }
    private var isFavorite: Bool { model.favoriteIDs.contains(product.id) }
    private var isDemo: Bool { model.origin == .demo }

    /// Neu rechnen, wenn ein anderes Produkt gezeigt wird oder neue Preise geladen sind.
    private var similarKey: String {
        "\(product.id)|\(model.products.count)|\(model.loadedAt?.timeIntervalSince1970 ?? 0)"
    }

    /// Bis zu acht andere Produkte derselben Kategorie mit Preis, günstigste zuerst (bei Gleichstand nach Name).
    static func similarProducts(to product: GroceryProduct, in products: [GroceryProduct],
                                limit: Int = 8, now: Date = .now) -> [GroceryProduct] {
        let candidates = products.compactMap { candidate -> (product: GroceryProduct, price: Decimal)? in
            guard candidate.id != product.id, candidate.category == product.category,
                  let price = candidate.cheapestPrice(now: now)?.price else { return nil }
            return (product: candidate, price: price)
        }
        let ordered = candidates.sorted { left, right in
            if left.price != right.price { return left.price < right.price }
            let order = left.product.name.localizedStandardCompare(right.product.name)
            return order == .orderedSame ? left.product.id < right.product.id : order == .orderedAscending
        }
        return ordered.prefix(limit).map { $0.product }
    }

    /// Text zum Teilen: Name, Preis und Markt mit Datum; keine Datenquelle.
    static func shareText(for product: GroceryProduct, best: PriceObservation?) -> String {
        let title = ProductTile.title(for: product)
        guard let best else { return "\(title) – gefunden mit Korblo" }
        return "\(title) ab \(PriceFormatting.euro(best.price)) bei \(best.marketName) "
            + "(Stand \(PriceFormatting.shortDate(best.observedAt))) – gefunden mit Korblo"
    }

    var body: some View {
        let prices = ProductPriceRanking.sorted(product.comparisonPrices())
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 0) {
                        topSections(best: prices.first)
                        priceSections(prices)
                        detailSections
                    }
                    .padding(.horizontal, Metrics.page)
                    similarSection
                }
                .padding(.top, Metrics.Space.one)
                .padding(.bottom, Metrics.Space.five)
                .frame(maxWidth: 620)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .korbloScreen()
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) { topBar(best: prices.first) }
            .safeAreaInset(edge: .bottom, spacing: 0) { bottomBar }
            .sheet(item: $feedbackRequest) { request in
                ProductFeedbackSheet(account: model.account, service: model.feedbackService,
                                     product: product, request: request)
                    .presentationDragIndicator(.visible)
            }
            .task(id: similarKey) {
                similar = Self.similarProducts(to: product, in: model.products)
            }
            .onChange(of: model.selectedProduct?.id) { oldID, newID in
                // Eine Karte unter „Ähnliche Produkte“ wählt über `model.selectedProduct` ein anderes Produkt.
                // Liegt dieses Blatt nicht am Hauptfenster (Suche, Korb, andere Größe), schließt es sich,
                // damit die neue Produktseite erscheinen kann.
                if let newID, newID != product.id, oldID != product.id { dismiss() }
            }
        }
        .sheet(item: $selectedPrice) { price in
            PriceDetailsSheet(price: price)
        }
    }

    // MARK: - Kopf, Bild, Titel

    @ViewBuilder
    private func topSections(best: PriceObservation?) -> some View {
        heroImage
        ProductImageCredit(product: product)
            .padding(.top, Metrics.Space.two)
        titleBlock(best: best)
            .padding(.top, Metrics.Space.four)
    }

    /// Kopf des Blatts, bleibt beim Rollen stehen: Schließen, Merken und Teilen sind immer erreichbar, und der
    /// Inhalt rollt nicht mehr unter den Greifer des Blatts (Durchgang 13.12.).
    private func topBar(best: PriceObservation?) -> some View {
        header(best: best)
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.four)
            .padding(.bottom, Metrics.Space.two)
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
            .background(AppColors.paper)
    }

    /// Runde Knöpfe: links Schließen, rechts Merken und Teilen.
    private func header(best: PriceObservation?) -> some View {
        HStack(spacing: Metrics.Space.two) {
            RoundIconButton(systemImage: "xmark", label: "Schließen") { dismiss() }
                .accessibilityIdentifier("product.close")
            Spacer(minLength: Metrics.Space.two)
            RoundIconButton(systemImage: isFavorite ? "heart.fill" : "heart",
                            label: isFavorite ? "Aus Favoriten entfernen" : "Merken",
                            tint: isFavorite ? AppColors.accent : AppColors.ink,
                            selected: isFavorite) {
                model.toggleFavorite(product)
            }
            .accessibilityIdentifier("product.favorite")
            ShareLink(item: Self.shareText(for: product, best: best)) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(AppColors.ink)
                    .frame(width: Metrics.touch, height: Metrics.touch)
                    .background(AppColors.card, in: Circle())
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Teilen")
            .accessibilityIdentifier("product.share")
        }
    }

    private var heroImage: some View {
        ProductImage(url: product.imageURL, category: product.category, size: 240,
                     tile: ProductTileText(product: product), fill: true,
                     background: AppColors.card, cornerRadius: Metrics.Radius.hero)
            .frame(maxWidth: .infinity)
            .frame(height: 240)
    }

    /// Kurzname der Kategorie über dem Titel; „Sonstiges“ sagt nichts und entfällt.
    private var categoryLine: String? {
        CategoryStyle.id(for: product.category) == "sonstiges" ? nil : CategoryStyle.shortLabel(for: product.category)
    }

    /// Marke und Packung unter dem Titel („Borggreve · 250 g“).
    private var detailLine: String? {
        let brand = product.brandName?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let size = product.packageSize.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = [brand, size].filter { !$0.isEmpty }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private func titleBlock(best: PriceObservation?) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            if let categoryLine {
                Text(categoryLine)
                    .korbloText(13, .heavy, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            Text(product.name)
                .font(.display(24))
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if let detailLine {
                Text(detailLine)
                    .korbloText(14, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            pills(best: best)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Preis-Einordnung: gegen den Durchschnitt, sobald der Preisverlauf geladen ist, und der Rabatt eines Angebots.
    @ViewBuilder
    private func pills(best: PriceObservation?) -> some View {
        let discount = discountPercent(best)
        if priceLevel != nil || discount != nil {
            HStack(spacing: 6) {
                if let priceLevel {
                    KorbloPill(priceLevel.label, tone: priceLevel.tone)
                        .accessibilityLabel(priceLevel.accessibilityText)
                }
                if let discount {
                    KorbloPill("Angebot · -\(discount) %", tone: .butter)
                        .accessibilityLabel("Angebot, \(discount) Prozent unter dem Normalpreis")
                }
            }
            .padding(.top, Metrics.Space.one)
        }
    }

    /// Rabatt des günstigsten Preises gegenüber dem Normalpreis in Prozent; nil ohne Angebot.
    private func discountPercent(_ best: PriceObservation?) -> Int? {
        guard let best, let percent = OfferSort.discountPercent(best), percent > 0 else { return nil }
        return percent
    }

    // MARK: - Preise

    @ViewBuilder
    private func priceSections(_ prices: [PriceObservation]) -> some View {
        if let best = prices.first {
            ProductBestPriceCard(best: best, highest: prices.count > 1 ? prices.last?.price : nil, isDemo: isDemo)
                .padding(.top, Metrics.Space.four)
        }
        SectionHeader(title: "Preise je Markt")
            .padding(.top, Metrics.Space.five)
        ranking(prices)
            .padding(.top, Metrics.Space.three)
        offerEndedLink(prices)
        Text(rankingNote)
            .korbloText(12, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
            .padding(.top, Metrics.Space.two)
        DataNotice(model: model)
            .padding(.top, Metrics.Space.three)
    }

    @ViewBuilder
    private func ranking(_ prices: [PriceObservation]) -> some View {
        if prices.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.Space.one) {
                Text("Noch kein Preis beobachtet")
                    .korbloText(15, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                Text("Für diesen Artikel liegt noch keine Preisbeobachtung vor. Du kannst ihn trotzdem über „\(Wording.addToBasket)“ vormerken oder einen Preis melden.")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .padding(Metrics.Inset.card)
            .productPageCard(radius: Metrics.Radius.panel)
            .accessibilityElement(children: .combine)
        } else {
            ProductPriceRanking(prices: prices, isDemo: isDemo) { price in
                selectedPrice = price
            }
        }
    }

    /// Ein Angebot kann schon vorbei sein: Meldung an die Korrektur, bei genau einem Angebot gleich mit Markt.
    @ViewBuilder
    private func offerEndedLink(_ prices: [PriceObservation]) -> some View {
        let offers = prices.filter(\.isOfferPrice)
        if !offers.isEmpty {
            Button {
                feedbackRequest = ProductFeedbackRequest(kind: .offerEnded, price: offers.count == 1 ? offers.first : nil)
            } label: {
                Text("Angebot schon vorbei? Kurz melden")
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.accent)
                    .frame(minHeight: Metrics.touch, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("product.offerEnded")
        }
    }

    private var rankingNote: String {
        let rule = isBasic
            ? "Je Markt das günstigste passende Angebot, umgerechnet auf \(product.packageSize)."
            : "Je Markt zählt die neueste passende Beobachtung."
        return rule + " Preise sind Beobachtungen, keine garantierten Marktpreise. Sie können je Filiale abweichen."
    }

    // MARK: - Weitere Abschnitte

    @ViewBuilder
    private var detailSections: some View {
        PriceHistorySection(model: model, product: product, onLevel: { level in priceLevel = level })
            .padding(.top, Metrics.Space.five)
        alarmSection
            .padding(.top, Metrics.Space.three)
        if isBasic {
            basicNote
                .padding(.top, Metrics.Space.five)
        } else {
            // Gleiches Produkt in anderen Packungen und Produktinfos; Basics fassen Größen und Marken selbst zusammen.
            OtherSizesSection(model: model, product: product, topSpacing: Metrics.Space.five)
            ProductInfoSection(model: model, product: product, topSpacing: Metrics.Space.five)
        }
        actionRows
            .padding(.top, Metrics.Space.five)
    }

    /// Angemeldet liegt der Alarm im Konto (docs/PREISALARME.md), auch für Basics. Gerätealarme prüfen nur
    /// geladene Artikel; Basics bekommen ohne Anmeldung darum keinen.
    @ViewBuilder
    private var alarmSection: some View {
        if !isBasic || model.usesServerAlarms {
            PriceAlarmSection(model: model, product: product)
        } else if let match = model.alarmMatch(for: product) {
            PriceAlarmBadge(observation: match)
                .padding(Metrics.Inset.card)
                .productPageCard()
        }
    }

    private var basicNote: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            SectionHeader(title: "Produktinfos")
            Text("Hier sind vergleichbare Artikel verschiedener Marken zusammengefasst. Nährwerte und Zutaten stehen beim einzelnen Artikel.")
                .korbloText(14, relativeTo: .subheadline)
                .foregroundStyle(AppColors.inkSecondary)
                .padding(Metrics.Inset.card)
                .productPageCard()
        }
    }

    /// „Preis melden“, Kassenbon und „Fehler melden“ als ruhige Zeilen in einer Karte.
    private var actionRows: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Kicker("Mithelfen")
                .padding(.horizontal, Metrics.Space.one)
            VStack(spacing: 0) {
                PriceReportButton(model: model)
                    .buttonStyle(.productActionRow)
                ProductRowDivider()
                // Viele Preise auf einmal: ganzer Bon (docs/KASSENBON.md).
                ReceiptScanButton(model: model)
                    .buttonStyle(.productActionRow)
                ProductRowDivider()
                ProductFeedbackButton {
                    feedbackRequest = ProductFeedbackRequest(kind: .price, price: nil)
                }
            }
            .productPageCard(radius: Metrics.Radius.large)
            .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
        }
    }

    /// Reihe zum Wischen über die ganze Breite; nur wenn es andere Produkte der Kategorie mit Preis gibt.
    @ViewBuilder
    private var similarSection: some View {
        if !similar.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.Space.three) {
                SectionHeader(title: "Ähnliche Produkte")
                    .padding(.horizontal, Metrics.page)
                ProductRail(model: model, products: similar)
            }
            .padding(.top, Metrics.Space.five)
        }
    }

    // MARK: - Leiste unten

    private var bottomBar: some View {
        ProductBottomBar {
            if isInBasket {
                Button { model.toggleShopping(product) } label: {
                    Label(Wording.removeFromBasket, systemImage: "checkmark")
                }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("product.listAction")
            } else {
                Button { model.toggleShopping(product) } label: {
                    Label(Wording.addToBasket, systemImage: "plus")
                }
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("product.listAction")
            }
        }
    }
}

#Preview("Produktseite") {
    let model = PriceListModel(environment: .demo)
    if let product = try? DemoPriceService().loadProducts().first {
        ProductDetailSheet(model: model, product: product)
    }
}
