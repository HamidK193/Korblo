import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Startseite nach UX v3 (docs/UX_V3_EINFACH.md „Start“): kompakter Kopf mit Wortmarke, Standort, Glocke und
/// Suchfeld; auf dem ersten Bildschirm „Dein Korb“ mit dem günstigsten Laden, „Oft gekauft“ und „Angebote für dich“.
/// Erst nach dem Rollen Kategorien, Basics und der kurze Fußbereich. Der Einkaufsplan auf Start ist seit 17.12.2026
/// erlaubt (die Regel vom 12.12. ist aufgehoben).
struct HomeScreen: View {
    let model: PriceListModel
    @State private var showsNotifications = false
    @State private var showsScanner = false
    /// Name der Kategorie, deren Seite gerade offen ist.
    @State private var openCategory: String?

    var body: some View {
        ScrollView {
            content
        }
        // Der Kopf bleibt oben stehen; der Inhalt läuft unter seinen runden Ecken durch.
        .safeAreaInset(edge: .top, spacing: 0) {
            HomeHeader(model: model, openNotifications: { showsNotifications = true },
                       openScanner: { showsScanner = true })
        }
        .frame(maxWidth: 1080)
        .frame(maxWidth: .infinity)
        .korbloScreen()
        // Der Titel steht nur am Zurück-Knopf der Unterseiten; die Leiste selbst ersetzt `HomeHeader`.
        .navigationTitle(Wording.tabHome)
        .toolbar(.hidden, for: .navigationBar)
        .refreshable {
            await model.loadStartPage(force: true)
            await model.reload()
            await model.loadBasicSummaries()
        }
        .navigationDestination(isPresented: $showsNotifications) {
            PriceAlertsScreen(model: model)
        }
        .navigationDestination(item: $openCategory) { category in
            CategoryScreen(model: model, category: category)
        }
        .sheet(isPresented: $showsScanner) {
            ProductScannerSheet(model: model)
        }
    }

    /// Abschnitte mit Seitenrand; Reihen zum Wischen laufen bis an den Bildschirmrand.
    private var content: some View {
        let rows = HomeStartRows(model: model)
        let imageURLs = Self.imageURLs(rows: rows, model: model)
        return VStack(alignment: .leading, spacing: Metrics.Space.five) {
            notices
            HomeBasketCard(model: model)
                .padding(.horizontal, Metrics.page)
            HomeProductSection(model: model, title: "Oft gekauft", products: rows.frequent,
                               identifier: "home.frequent")
            if model.products.isEmpty && model.startPage == nil {
                emptyState
            } else {
                HomeOffersSection(model: model, rows: rows)
            }
            categories
            HomeBasicsSection(model: model)
            if !model.products.isEmpty || !model.basicSummaries.isEmpty || model.startPage != nil {
                HomeFooter(model: model)
            }
        }
        .padding(.top, Metrics.Space.four)
        .padding(.bottom, Metrics.Space.six)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(AppColors.ink)
        // Bilder aller Karten vorab laden; eine Karte erscheint erst mit geladenem Bild. Die Basics-Bilder stehen
        // erst nach dem Laden der Liste aus basic_images fest (sonst lädt sie nur eine sichtbare Basics-Karte).
        .task { await BasicImageCatalog.shared.load() }
        .task(id: imageURLs) {
            guard model.origin != .demo else { return }
            HomeImageGate.shared.prepare(imageURLs)
        }
    }

    /// Bildadressen aller Kandidaten der Startseite, in Reihenfolge der Reihen.
    private static func imageURLs(rows: HomeStartRows, model: PriceListModel) -> [URL] {
        var seen = Set<URL>()
        let products = rows.allProducts.compactMap { ProductImage.loadedURL(for: $0.imageURL, size: homeCardImageSize) }
        let basicURLs = model.startPage.map { $0.basics.compactMap(\.imageURL) }
            ?? model.basicSummaries.compactMap { HomeBasicsSection.imageURL($0) }
        return (products + basicURLs).filter { seen.insert($0).inserted }
    }

    /// Hinweise zu Demo-, Offline- und Standort-Daten sowie Laden und Fehler; ohne Anlass steht hier nichts.
    @ViewBuilder private var notices: some View {
        // `--measure-start` (UI-Test der Ladezeit): Sekunden bis zur ersten Reihe mit Bildern.
        if LaunchFlags.measureStart, let seconds = StartTiming.shared.seconds {
            Text(String(format: "Startzeit %.2f s · %@", seconds, StartTiming.shared.source))
                .korbloText(12, relativeTo: .caption)
                .accessibilityIdentifier("home.startTime")
                .padding(.horizontal, Metrics.page)
        }
        DataNotice(model: model, hidesScope: true)
            .padding(.horizontal, Metrics.page)
        CatalogFeedback(model: model)
            .padding(.horizontal, Metrics.page)
        // Vorschau eines ungebuchten Anzeigenplatzes, nur mit Startargument im Demo-Modus (UI-Tests).
        if model.origin == .demo && LaunchFlags.arguments.contains("--preview-ad-slot") {
            AdSlot()
                .padding(.horizontal, Metrics.page)
        }
    }

    /// Kategorien als eine Reihe, erst nach dem Rollen (UX v3).
    @ViewBuilder private var categories: some View {
        let entries = HomeCategories.entries(from: model.categories)
        if !entries.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.Space.three) {
                SectionHeader(title: "Kategorien")
                    .padding(.horizontal, Metrics.page)
                HomeCategories(entries: entries) { openCategory = $0 }
            }
        }
    }

    /// Nach dem Laden ohne Beobachtungen; beim ersten Laden und bei Fehlern zeigt `CatalogFeedback` den Stand.
    @ViewBuilder private var emptyState: some View {
        if !model.isLoading && model.errorMessage == nil {
            CatalogEmptyView(title: "Noch keine Beobachtungen",
                             message: "Lade die verfügbaren Produktbeobachtungen erneut.",
                             actionTitle: "Erneut laden") {
                Task { await model.reload() }
            }
        }
    }

}

#Preview("Start · Demo") {
    let model = PriceListModel(environment: .demo)
    NavigationStack { HomeScreen(model: model) }
        .task { await model.loadIfNeeded() }
}
