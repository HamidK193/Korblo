import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Karten für Katalogartikel, Server-Treffer und Basics in Suche und Kategorie. Sie sehen aus wie
// `ProductListRow` (weiße Karte mit Rand, Radius 18), öffnen aber erst die Preise des Artikels.

/// Katalogartikel als Zeile. Ohne jeden Preis: „Noch kein Preis“, vergleichbarer Basics-Preis und „Preis melden“.
struct CatalogArticleCard: View {
    let model: PriceListModel
    let article: CatalogArticle
    let searchKindLabel: String?
    let open: () -> Void

    /// Hat der Artikel woanders einen Preis, lädt ihn erst das Produkt-Blatt.
    private var emptyText: String {
        article.hasPrice ? "Preisbeobachtungen im Detail" : UnpricedCatalog.noPriceLabel
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            HStack(alignment: .center, spacing: Metrics.Space.two) {
                Button(action: open) {
                    ProductRowContent(model: model, product: article.product, emptyText: emptyText,
                                      searchKindLabel: searchKindLabel)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("search.article.\(article.entry.id.uuidString)")
                .accessibilityLabel(ProductRowContent.accessibilityText(model: model, product: article.product,
                                                                        emptyText: emptyText,
                                                                        searchKindLabel: searchKindLabel))
                .accessibilityHint("Öffnet die Preise je Markt")
                ProductRowBasketButton(model: model, product: article.product)
            }
            if !article.hasPrice {
                unpricedActions
                    .padding(.leading, 56 + Metrics.Space.three)
            }
        }
        .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row)
    }

    private var unpricedActions: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            if let comparable = UnpricedCatalog.comparable(basicType: article.entry.basicType,
                                                            summaries: model.basicSummaries,
                                                            lowest: model.basicLowestOffers) {
                // Vergleichspreis mit dem Datum genau dieser Beobachtung, klein rechts.
                HStack(alignment: .center, spacing: Metrics.Space.two) {
                    BasicOpenButton(model: model, summary: comparable.summary) { _ in
                        Text(comparable.text)
                            .underline()
                            .korbloText(13, .semibold, relativeTo: .footnote)
                            .foregroundStyle(AppColors.accent)
                            .multilineTextAlignment(.leading)
                            .frame(minHeight: Metrics.touch, alignment: .leading)
                            .contentShape(Rectangle())
                    }
                    .accessibilityHint("Öffnet den Produkttyp mit den Preisen je Markt.")
                    .accessibilityIdentifier("search.article.comparable.\(article.entry.id.uuidString)")
                    Spacer(minLength: 0)
                    ObservedDate(date: comparable.observedAt)
                }
            }
            PriceReportButton(model: model, gtin: article.entry.gtin)
                .buttonStyle(.korbloSecondaryCompact)
        }
    }
}

/// Server-Treffer der Suche ohne Katalogeintrag: Name und Hinweis. Die Übersicht der Suche nennt keine
/// Bedingungen des Preises, deshalb zeigt erst das Produkt-Blatt die Preise mit Datum.
struct CatalogHitCard: View {
    let hit: ArticleSearchHit
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(alignment: .center, spacing: Metrics.Space.three) {
                ProductImage(url: nil, category: "Sonstiges", size: 56,
                             tile: ProductTileText(brand: hit.brandName, name: hit.name, packageSize: nil))
                VStack(alignment: .leading, spacing: 3) {
                    Text(hit.name)
                        .korbloText(15, .bold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(2)
                    Text(hit.offerCount > 0 ? "Preisbeobachtungen im Detail" : "Katalogartikel")
                        .korbloText(12, .semibold, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(AppColors.chevron)
                    .accessibilityHidden(true)
            }
            .multilineTextAlignment(.leading)
            .frame(minHeight: Metrics.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("search.article.\(hit.id.uuidString)")
        .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row)
    }
}

/// Produkttyp („Basic“) als Treffer bei „Nur Basics“: Bild, Name, günstigster Vergleichspreis, Zahl der
/// Märkte und rechts nur das Datum.
struct BasicResultCard: View {
    let model: PriceListModel
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures

    var body: some View {
        BasicOpenButton(model: model, summary: summary) { isLoading in
            HStack(alignment: .center, spacing: Metrics.Space.three) {
                ProductImage(url: BasicProduct.imageURL(for: summary.basicType),
                             category: BasicProduct.category(for: summary.basicType), size: 56)
                VStack(alignment: .leading, spacing: 3) {
                    Text(summary.basicName)
                        .korbloText(15, .bold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(2)
                    priceLine
                    marketLine
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if isLoading { ProgressView() }
            }
            .multilineTextAlignment(.leading)
            .contentShape(Rectangle())
        }
        .accessibilityIdentifier("search.basic.\(summary.basicType)")
        .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row)
    }

    private var priceLine: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text("ab")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
            Text(PriceFormatting.euro(figures.price))
                .font(.display(19))
                .foregroundStyle(AppColors.accent)
                .fixedSize(horizontal: true, vertical: false)
            Text(summary.referenceText(converted: figures.isConverted))
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
        }
    }

    private var marketLine: some View {
        HStack(alignment: .center, spacing: 6) {
            Text(figures.marketCount == 1 ? "1 Markt" : "\(figures.marketCount) Märkte")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
            Spacer(minLength: 0)
            if let date = figures.observedAt {
                ObservedDate(date: date)
            }
        }
    }
}

/// Knopf, der einen Produkttyp („Basic“) lädt und wie die Basics der Startseite als Produkt öffnet
/// (Bild, günstigstes Angebot je Kette, Korb). `label` bekommt, ob gerade geladen wird.
struct BasicOpenButton<Content: View>: View {
    let model: PriceListModel
    let summary: BasicSummary
    @ViewBuilder let label: (_ isLoading: Bool) -> Content
    @State private var isLoading = false
    @State private var failed = false

    var body: some View {
        Button {
            guard !isLoading else { return }
            isLoading = true
            Task {
                do {
                    model.selectedProduct = try await model.loadBasicProduct(summary)
                } catch is CancellationError {
                    // Abgebrochen: nichts anzeigen.
                } catch {
                    failed = true
                }
                isLoading = false
            }
        } label: {
            label(isLoading)
        }
        .buttonStyle(.plain)
        .disabled(isLoading)
        .alert("Produkt nicht geladen", isPresented: $failed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Das Produkt konnte gerade nicht geladen werden. Bitte versuche es erneut.")
        }
    }
}

/// Auswahl für das Blatt, das die Preise eines Katalogartikels oder Server-Treffers lädt.
enum CatalogSelection: Identifiable {
    case article(CatalogEntry)
    case searchHit(ArticleSearchHit)

    var id: UUID {
        switch self {
        case .article(let entry): entry.id
        case .searchHit(let hit): hit.id
        }
    }

    var name: String {
        switch self {
        case .article(let entry): entry.name
        case .searchHit(let hit): hit.name
        }
    }
}

/// Lädt die Preisbeobachtungen eines Katalogartikels und zeigt danach die Produktseite.
struct CatalogProductDetail: View {
    let model: PriceListModel
    let selection: CatalogSelection
    @Environment(\.dismiss) private var dismiss
    @State private var product: GroceryProduct?
    @State private var isLoading = true
    @State private var couldNotLoad = false
    @State private var attempt = 0

    var body: some View {
        Group {
            if let product {
                ProductDetailSheet(model: model, product: product)
            } else {
                NavigationStack {
                    placeholder
                        .korbloScreen()
                        .navigationTitle("Katalogartikel")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Schließen") { dismiss() }
                            }
                        }
                }
            }
        }
        .task(id: attempt) {
            isLoading = true
            couldNotLoad = false
            defer { if !Task.isCancelled { isLoading = false } }
            do {
                let loaded: GroceryProduct?
                switch selection {
                case .article(let entry): loaded = try await model.loadSearchProduct(for: entry)
                case .searchHit(let hit): loaded = try await model.loadSearchProduct(for: hit)
                }
                try Task.checkCancellation()
                product = loaded
            } catch {
                if !Task.isCancelled { couldNotLoad = true }
            }
        }
    }

    private var placeholder: some View {
        VStack(spacing: Metrics.Space.three) {
            Text(selection.name)
                .font(.display(21))
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            if isLoading {
                ProgressView("Preisbeobachtungen werden geladen …")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            } else if couldNotLoad {
                Text("Preisdetails sind gerade nicht verfügbar.")
                    .korbloText(14, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
                Button("Erneut versuchen") { attempt += 1 }
                    .buttonStyle(.korbloSecondaryCompact)
            } else {
                Text("Für diesen Artikel liegt noch keine Preisbeobachtung vor.")
                    .korbloText(14, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .multilineTextAlignment(.center)
        .padding(Metrics.page)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
