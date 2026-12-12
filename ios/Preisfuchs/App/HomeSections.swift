import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Abschnitte der Startseite unter den Kategorien (docs/APP_ABGLEICH.md „Start“): Angebote, Basics,
// „Zuletzt angesehen“. Jeder Abschnitt liest das Modell selbst und fehlt ganz, wenn er nichts zu zeigen hat.

/// Abstand zwischen Abschnittsüberschrift und Reihe (wie `gap: 14` in der Android-App).
private let homeHeaderSpacing: CGFloat = 14

/// Abschnitt mit einer Reihe von Produktkarten zum Wischen: Überschrift mit Seitenrand, die Reihe läuft
/// bis an den Bildschirmrand (`ProductRail` bringt den Seitenrand selbst mit).
struct HomeProductSection: View {
    let model: PriceListModel
    let title: String
    var action: String? = nil
    var onAction: (() -> Void)? = nil
    let products: [GroceryProduct]
    /// Kennung des Abschnitts für UI-Tests, z. B. `home.offers`.
    let identifier: String

    var body: some View {
        VStack(alignment: .leading, spacing: homeHeaderSpacing) {
            SectionHeader(title: title, action: action, onAction: onAction)
                .padding(.horizontal, Metrics.page)
            ProductRail(model: model, products: products)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier(identifier)
    }
}

/// Angebote als Reihe, größter Rabatt zuerst, rechts „Alle“ zum Tab Angebote. Gibt es keine Angebote,
/// steht an derselben Stelle als Ersatz „Gerade beobachtet“ (docs/APP_ABGLEICH.md, Start, Punkt 5).
struct HomeOffersSection: View {
    let model: PriceListModel

    /// Höchstens zwölf Angebote, größter Rabatt zuerst (wie `deals` in mobile/src/app/(tabs)/index.tsx).
    nonisolated static func topOffers(_ offers: [GroceryProduct], limit: Int = 12, now: Date = .now) -> [GroceryProduct] {
        Array(OfferSort.discount.sorted(offers, now: now).prefix(limit))
    }

    /// „In deiner Nähe“ nur, wenn die Preise wirklich auf den Umkreis beschränkt sind.
    nonisolated static func title(hasLocation: Bool) -> String {
        hasLocation ? "Angebote in deiner Nähe" : "Aktuelle Angebote"
    }

    var body: some View {
        let offers = Self.topOffers(model.offerProducts)
        if !offers.isEmpty {
            HomeProductSection(model: model, title: Self.title(hasLocation: model.nearbyChains != nil),
                               action: "Alle", onAction: { model.selectedTab = .offers },
                               products: offers, identifier: "home.offers")
        } else {
            let observed = model.recentlyObservedProducts
            if !observed.isEmpty {
                HomeProductSection(model: model, title: "Gerade beobachtet",
                                   action: "Alle", onAction: { model.selectedTab = .search },
                                   products: observed, identifier: "home.observed")
            }
        }
    }
}

/// „Zuletzt angesehen“: nur Produkte, die man selbst geöffnet hat; ohne solche fehlt der Abschnitt.
struct HomeRecentSection: View {
    let model: PriceListModel

    var body: some View {
        let recent = model.recentlyViewedProducts
        if !recent.isEmpty {
            HomeProductSection(model: model, title: "Zuletzt angesehen", products: recent, identifier: "home.recent")
        }
    }
}

/// Eine Basics-Karte: Typ mit Preis, Marktzahl und Datum aus denselben Angeboten wie im Produkt-Blatt.
private struct HomeBasicEntry: Identifiable {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    var id: String { summary.id }
}

/// Produkttypen („Basics“): günstigster beobachteter Preis je Typ, umgerechnet auf dieselbe Menge.
/// Mit Standort zählen nur Ketten im Umkreis (`PriceListModel.basicCardFigures`). Ein Tipp öffnet den
/// Typ wie jedes andere Produkt (Bild, Preise je Markt, Korb).
@MainActor
struct HomeBasicsSection: View {
    let model: PriceListModel
    @State private var loadingType: String?
    @State private var loadFailed = false

    /// „In deiner Nähe“ nur mit Standort; sonst stammen die Preise aus ganz Deutschland.
    nonisolated static func title(hasLocation: Bool) -> String {
        hasLocation ? "Günstig in deiner Nähe" : "Günstige Basics"
    }

    /// Karten in Reihenfolge der Übersicht; ohne Angebot einer Standardkette entfällt die Karte.
    private var entries: [HomeBasicEntry] {
        model.basicSummaries.compactMap { summary in
            model.basicCardFigures(summary).map { HomeBasicEntry(summary: summary, figures: $0) }
        }
    }

    var body: some View {
        let shown = entries
        if !shown.isEmpty {
            VStack(alignment: .leading, spacing: homeHeaderSpacing) {
                SectionHeader(title: Self.title(hasLocation: model.nearbyChains != nil),
                              meta: "Vergleichbare Artikel aller Marken")
                    .padding(.horizontal, Metrics.page)
                rail(shown)
            }
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("home.basics")
            .alert("Produkt nicht geladen", isPresented: $loadFailed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Das Produkt konnte gerade nicht geladen werden. Bitte versuche es erneut.")
            }
        }
    }

    private func rail(_ shown: [HomeBasicEntry]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(alignment: .top, spacing: Metrics.Space.three) {
                ForEach(shown) { entry in
                    HomeBasicCard(summary: entry.summary, figures: entry.figures,
                                  isLoading: loadingType == entry.id) { openBasic(entry.summary) }
                }
            }
            .padding(.horizontal, Metrics.page)
        }
    }

    private func openBasic(_ summary: BasicSummary) {
        guard loadingType == nil else { return }
        loadingType = summary.id
        Task {
            do {
                model.selectedProduct = try await model.loadBasicProduct(summary)
            } catch is CancellationError {
                // Abgebrochen: nichts anzeigen.
            } catch {
                loadFailed = true
            }
            loadingType = nil
        }
    }
}

/// Basics-Karte im Aussehen der Produktkarten (`ProductTile`): weiße Karte, Bild aus der Datenbank,
/// Name, „ab“-Preis in Tomate, Menge, Marktzahl und unten rechts nur das Datum.
private struct HomeBasicCard: View {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    let isLoading: Bool
    let open: () -> Void

    private var marketText: String {
        figures.marketCount == 1 ? "1 Markt" : "\(figures.marketCount) Märkte"
    }

    /// Der Hinweis auf das KI-Bild steht nur hier im Screenreader-Label, nicht sichtbar am Bild (AGENTS.md).
    private var accessibilityText: String {
        var parts = [summary.basicName]
        if BasicImageCatalog.shared.url(for: summary.basicType, thumbnail: true) != nil {
            parts.append(BasicImageCatalog.accessibilityLabel)
        }
        parts.append("ab \(PriceFormatting.euro(figures.price)) \(summary.referenceLabel)")
        parts.append(marketText)
        if let date = figures.observedAt {
            parts.append("Stand \(PriceFormatting.date(date))")
        }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Button(action: open) { card }
            .buttonStyle(.plain)
            .disabled(isLoading)
            .accessibilityLabel(accessibilityText)
            .accessibilityValue(isLoading ? "Wird geladen" : "")
            .accessibilityHint("Öffnet das Produkt mit den Preisen je Markt")
            .accessibilityIdentifier("home.basic.\(summary.id)")
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 6) {
            image
            Text(summary.basicName)
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.ink)
                .lineLimit(2)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, minHeight: 34, alignment: .topLeading)
            price
            details
        }
        .padding(10)
        .frame(width: 150, alignment: .leading)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.card, style: .continuous))
    }

    /// Bild nur aus der Datenbank (`basic_images`); bis es da ist, die Pastellfläche der Kategorie.
    private var image: some View {
        ProductImage(url: BasicProduct.imageURL(for: summary.basicType),
                     category: BasicProduct.category(for: summary.basicType), size: 104,
                     fill: true, background: AppColors.card)
            .frame(height: 104)
            .overlay {
                if isLoading {
                    ProgressView()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(AppColors.card.opacity(0.7),
                                    in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
                }
            }
    }

    private var price: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text("ab")
                .korbloText(13, .heavy, relativeTo: .footnote)
                .foregroundStyle(AppColors.ink)
            Text(PriceFormatting.euro(figures.price))
                .font(.display(21))
                .foregroundStyle(AppColors.accent)
                .fixedSize(horizontal: true, vertical: false)
        }
    }

    /// Menge, darunter links die Marktzahl und rechts nur das Datum der günstigsten Beobachtung.
    private var details: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(summary.referenceLabel)
                .korbloText(11, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
                .lineLimit(1)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(marketText)
                    .korbloText(11, relativeTo: .caption2)
                    .foregroundStyle(AppColors.inkSecondary)
                    .lineLimit(1)
                Spacer(minLength: 0)
                if let date = figures.observedAt {
                    ObservedDate(date: date)
                }
            }
        }
    }
}
