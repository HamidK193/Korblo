import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Abschnitte der Startseite unter den Kategorien (docs/APP_ABGLEICH.md „Start: neue Reihen, nur Karten mit Bild,
// kurzer Fußbereich“; Vorlage mobile/src/app/(tabs)/index.tsx): Angebote, Basics, „Stark reduziert“, „Hilf mit“
// und „Märkte in deiner Nähe“, vier Kategorie-Reihen, Favoriten und „Zuletzt angesehen“. Auf Start stehen nur
// Karten, deren Bild geladen ist; leere Reihen fallen weg.

/// Abstand zwischen Abschnittsüberschrift und Reihe (wie `gap: 14` in der Android-App).
private let homeHeaderSpacing: CGFloat = 14
/// Kantenlänge der Kartenbilder (`ProductTile`), danach richtet sich die geladene Bildgröße.
let homeCardImageSize: CGFloat = 104

/// Alle Reihen der Startseite, einmal je Darstellung: aus `start_page` (eine Abfrage, docs/START_RPC.md), sonst
/// wie bisher aus allen geladenen Preisen (`HomeRows`, Rückfall ohne Standort oder nach Fehlern).
@MainActor
struct HomeStartRows {
    let offers: [GroceryProduct]
    /// Ersatz für die Angebote, wenn es keine gibt.
    let observed: [GroceryProduct]
    let reduced: [GroceryProduct]
    let categoryRows: [HomeRows.CategoryRow]
    let favorites: [GroceryProduct]
    let recent: [GroceryProduct]

    init(model: PriceListModel) {
        // Im Demo-Modus haben die Artikel keine Bilder; dort stehen alle Karten (wie in der Android-App).
        let demo = model.origin == .demo
        let shown = { (product: GroceryProduct) in
            demo || ProductImage.loadedURL(for: product.imageURL, size: homeCardImageSize) != nil
        }
        if let page = model.startPage {
            // Die RPC liefert nur Artikel mit Preis und Bild, je Reihe bis zu 16, keinen doppelt.
            let rows = page.productRows
            offers = rows.offers
            observed = rows.offers.isEmpty ? rows.observed : []
            reduced = rows.reduced
            categoryRows = rows.categories.map { row in
                HomeRows.CategoryRow(title: HomeRows.categoryRowSpecs.first { $0.category == row.category }?.title ?? row.title,
                                     category: row.category, products: row.products)
            }
        } else {
            let products = model.products.filter(shown)
            offers = HomeRows.offers(products)
            observed = offers.isEmpty ? PriceListModel.recentlyObserved(products) : []
            reduced = HomeRows.reduced(products)
            categoryRows = HomeRows.categoryRows(products, excluding: offers + reduced)
        }
        // Wie alle Reihen der Startseite nur Artikel mit Preis (Betreiberentscheidung 14.12.2026, wie die Website);
        // Favoriten ohne Preis bleiben auf den Seiten „Favoriten“ und „Korb“.
        let priced = { (product: GroceryProduct) in shown(product) && product.hasCurrentPrice() }
        favorites = Array(model.favoriteProducts.filter(priced).prefix(HomeRows.limit))
        recent = Array(model.recentlyViewedProducts.filter(priced).prefix(HomeRows.limit))
    }

    /// Alle Produkte, deren Bilder die Startseite vorab lädt.
    var allProducts: [GroceryProduct] {
        [offers, observed, reduced, categoryRows.flatMap(\.products), favorites, recent].flatMap { $0 }
    }
}

/// Abschnitt mit einer Reihe von Produktkarten zum Wischen: Überschrift mit Seitenrand, die Reihe läuft
/// bis an den Bildschirmrand (`ProductRail` bringt den Seitenrand selbst mit). Es stehen nur Karten, deren
/// Bild geladen ist (`HomeImageGate`); ohne solche fehlt der ganze Abschnitt.
struct HomeProductSection: View {
    let model: PriceListModel
    let title: String
    var meta: String? = nil
    var action: String? = nil
    var onAction: (() -> Void)? = nil
    let products: [GroceryProduct]
    /// Kennung des Abschnitts für UI-Tests, z. B. `home.offers`.
    let identifier: String
    /// Welche Beobachtung die Karte zeigt; ohne Angabe der günstigste Preis.
    var observation: ((GroceryProduct) -> PriceObservation?)? = nil

    /// Höchstens zwölf Karten; Reihen aus `start_page` haben bis zu 16, die übrigen ersetzen Karten ohne Bild.
    private var shown: [GroceryProduct] {
        guard model.origin != .demo else { return Array(products.prefix(HomeRows.limit)) }
        let gate = HomeImageGate.shared
        return Array(products.filter { gate.isLoaded(ProductImage.loadedURL(for: $0.imageURL, size: homeCardImageSize)) }
            .prefix(HomeRows.limit))
    }

    var body: some View {
        let visible = shown
        if !visible.isEmpty {
            VStack(alignment: .leading, spacing: homeHeaderSpacing) {
                SectionHeader(title: title, meta: meta, action: action, onAction: onAction)
                    .padding(.horizontal, Metrics.page)
                ProductRail(model: model, products: visible, observation: observation)
            }
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier(identifier)
            .onAppear {
                // `--measure-start`: erste Reihe von Start mit Bildern steht.
                if LaunchFlags.measureStart, identifier == "home.offers" || identifier == "home.observed" {
                    StartTiming.shared.markRowsShown(source: model.startPage == nil ? "alle Preise" : "start_page")
                }
            }
        }
    }
}

/// „Angebote in deiner Nähe“ (ohne Standort „Angebote“), neueste zuerst, rechts „Alle“ zum Tab Angebote. Gibt es
/// keine Angebote, steht an derselben Stelle als Ersatz „Gerade beobachtet“.
struct HomeOffersSection: View {
    let model: PriceListModel
    let rows: HomeStartRows

    /// „In deiner Nähe“ nur, wenn die Preise wirklich auf den Umkreis beschränkt sind.
    nonisolated static func title(hasLocation: Bool) -> String {
        hasLocation ? "Angebote in deiner Nähe" : "Angebote"
    }

    var body: some View {
        if !rows.offers.isEmpty {
            HomeProductSection(model: model, title: Self.title(hasLocation: model.nearbyChains != nil || model.startPage != nil),
                               action: "Alle", onAction: { model.selectedTab = .offers },
                               products: rows.offers, identifier: "home.offers",
                               observation: { HomeRows.offerPrice($0) })
        } else {
            HomeProductSection(model: model, title: "Gerade beobachtet",
                               action: "Alle", onAction: { model.selectedTab = .search },
                               products: rows.observed, identifier: "home.observed")
        }
    }
}

/// Zwei Karten untereinander: „Hilf mit“ (Kassenbon) und, nur mit Standort, „Märkte in deiner Nähe“ mit den
/// Logos der bis zu fünf nächsten Ketten und dem Weg zur Karte mit Filialen und Umkreis.
struct HomeTiles: View {
    let model: PriceListModel
    let openReceipt: () -> Void
    let openMap: () -> Void
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = LocationPreference.defaultRadiusKM

    /// Ketten im Umkreis, die nächste zuerst (Netto-Firmen zählen als eine Kette).
    nonisolated static func nearestChains(_ distances: StoreDistances) -> [String] {
        var nearest: [String: Double] = [:]
        for (key, km) in distances.nearestKM {
            let chain = String(key.split(separator: ":").first ?? Substring(key))
            nearest[chain] = min(nearest[chain] ?? km, km)
        }
        return nearest.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value < $1.value }.map(\.key)
    }

    var body: some View {
        VStack(spacing: Metrics.Space.three) {
            HomeTile(tint: AppColors.pastelButter, systemImage: "hand.raised", title: "Hilf mit",
                     text: "Scanne deinen Kassenbon oder melde einen Preis. Gemeinsam gesammelte Preise machen Korblo für alle besser.",
                     action: "Kassenbon scannen", identifier: "home.help", onAction: openReceipt)
            // Wie bisher aus der eigenen Filialsuche; solange die fehlt, aus `start_page` (nur Standardketten).
            let ownSearch = model.storeDistances.flatMap { $0.isEmpty ? nil : Self.nearestChains($0) }
            let chains = ownSearch ?? model.startPage?.nearbyStandardChains ?? []
            if !chains.isEmpty {
                let radius = Int(LocationPreference.nearestRadius(radiusKM))
                HomeTile(tint: AppColors.pastelMint, systemImage: "mappin.circle", title: "Märkte in deiner Nähe",
                         text: "\(chains.count) \(chains.count == 1 ? "Kette" : "Ketten") im Umkreis von \(radius)\u{00a0}km",
                         action: "Karte zeigen", identifier: "home.markets", logos: Array(chains.prefix(5)),
                         onAction: openMap)
            }
        }
        .padding(.horizontal, Metrics.page)
    }
}

/// Karte mit Pastellton, Symbol, Titel, Text, optional Ketten-Logos und einem Knopf.
private struct HomeTile: View {
    let tint: Color
    let systemImage: String
    let title: String
    let text: String
    let action: String
    let identifier: String
    var logos: [String] = []
    let onAction: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            HStack(spacing: Metrics.Space.two) {
                Image(systemName: systemImage)
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(AppColors.ink)
                    .accessibilityHidden(true)
                Text(title)
                    .font(.display(19, relativeTo: .headline))
                    .foregroundStyle(AppColors.ink)
                    .accessibilityAddTraits(.isHeader)
            }
            Text(text)
                .korbloText(14, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .fixedSize(horizontal: false, vertical: true)
            if !logos.isEmpty {
                HStack(spacing: Metrics.Space.two) {
                    ForEach(logos, id: \.self) { StoreBadge(retailer: $0, size: 32) }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Nächste Märkte: \(logos.map { Chains.chain(id: $0)?.name ?? $0 }.joined(separator: ", "))")
            }
            Button(action, action: onAction)
                .buttonStyle(.korbloPrimaryCompact)
                .accessibilityIdentifier("\(identifier).action")
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tint, in: RoundedRectangle(cornerRadius: Metrics.Radius.xl, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier(identifier)
    }
}

/// Kurzer Fußbereich: eine Zeile zu den Quellen; die Pflicht-Nennungen stehen auf „Datenquellen“.
struct HomeFooter: View {
    let model: PriceListModel

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text("Preise sind Beobachtungen mit Datum. Quellen: Open Prices, Händlerprospekte, Meldungen, OpenStreetMap, Open Food Facts.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
            NavigationLink { DataSourcesScreen(model: model) } label: {
                Text("Datenquellen und Lizenzen")
                    .korbloText(13, .bold, relativeTo: .footnote)
                    .underline()
                    .foregroundStyle(AppColors.ink)
                    .frame(minHeight: Metrics.touch, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("home.dataSources")
        }
        .padding(.horizontal, Metrics.page)
        .accessibilityIdentifier("home.footer")
    }
}

/// Eine Basics-Karte: Typ mit Preis, Marktzahl und Datum aus denselben Angeboten wie im Produkt-Blatt, oder aus
/// `start_page` mit dem Bild von dort.
private struct HomeBasicEntry: Identifiable {
    let summary: BasicSummary
    let figures: BasicProduct.CardFigures
    var imageURL: URL? = nil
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

    /// Karten in Reihenfolge der Übersicht; ohne Angebot einer Standardkette entfällt die Karte. Auf Start nur
    /// Basics, deren Bild geladen ist (`HomeImageGate`), höchstens zwölf.
    private var entries: [HomeBasicEntry] {
        let demo = model.origin == .demo
        let gate = HomeImageGate.shared
        if let page = model.startPage {
            // Aus `start_page`: je Basic das günstigste Angebot in der Nähe, mit Bild, in Reihenfolge der Übersicht.
            let fromPage = page.basics.sorted { $0.position < $1.position }.compactMap { basic -> HomeBasicEntry? in
                guard let url = basic.imageURL, gate.isLoaded(url) else { return nil }
                return HomeBasicEntry(summary: basic.summary, figures: basic.figures, imageURL: url)
            }
            return Array(fromPage.prefix(HomeRows.limit))
        }
        let all = model.basicSummaries.compactMap { summary -> HomeBasicEntry? in
            guard demo || gate.isLoaded(Self.imageURL(summary)) else { return nil }
            return model.basicCardFigures(summary).map { HomeBasicEntry(summary: summary, figures: $0) }
        }
        return Array(all.prefix(HomeRows.limit))
    }

    /// Bild der Basics-Karte, wie `ProductImage` es lädt; nil ohne Bild in der Datenbank.
    static func imageURL(_ summary: BasicSummary) -> URL? {
        ProductImage.loadedURL(for: BasicProduct.imageURL(for: summary.basicType), size: homeCardImageSize)
    }

    var body: some View {
        let shown = entries
        if !shown.isEmpty {
            VStack(alignment: .leading, spacing: homeHeaderSpacing) {
                SectionHeader(title: Self.title(hasLocation: model.nearbyChains != nil || model.startPage != nil),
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
                    HomeBasicCard(summary: entry.summary, figures: entry.figures, imageURL: entry.imageURL,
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
    /// Bild aus `start_page`; sonst über `basic_images` (`BasicImageCatalog`).
    let imageURL: URL?
    let isLoading: Bool
    let open: () -> Void

    private var marketText: String {
        figures.marketCount == 1 ? "1 Markt" : "\(figures.marketCount) Märkte"
    }

    private var referenceText: String { summary.referenceText(converted: figures.isConverted) }

    /// Der Hinweis auf das KI-Bild steht nur hier im Screenreader-Label, nicht sichtbar am Bild (AGENTS.md).
    private var accessibilityText: String {
        var parts = [summary.basicName]
        if BasicImageCatalog.shared.url(for: summary.basicType, thumbnail: true) != nil {
            parts.append(BasicImageCatalog.accessibilityLabel)
        }
        parts.append("ab \(PriceFormatting.euro(figures.price)) \(referenceText)")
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
        ProductImage(url: imageURL ?? BasicProduct.imageURL(for: summary.basicType),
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
            Text(referenceText)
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

extension BasicSummary {
    /// Text am „ab“-Preis: „je 400 g“, bei umgerechnetem Preis „umgerechnet auf 400 g“.
    func referenceText(converted: Bool) -> String {
        guard converted else { return referenceLabel }
        let amount = BasicReference.amountText(amount: referenceAmount, unit: referenceUnit)
        return BasicProduct.priceNote(reference: amount, converted: true)
    }
}
