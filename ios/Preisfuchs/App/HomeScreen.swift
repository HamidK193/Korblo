import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Startseite nach dem gemeinsamen Konzept (docs/APP_ABGLEICH.md „Start“): Kopf in Creme mit Wortmarke,
/// Standort, Glocke und Suchfeld; darunter Kategorien, Angebote, Basics und „Zuletzt angesehen“.
/// Keine große Überschrift und kein Einkaufsplan (Betreiberentscheidung 12.12.2026); was im Korb liegt,
/// zeigt die Zahl am Tab.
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
        .korbloScreen()
        // Der Titel steht nur am Zurück-Knopf der Unterseiten; die Leiste selbst ersetzt `HomeHeader`.
        .navigationTitle(Wording.tabHome)
        .toolbar(.hidden, for: .navigationBar)
        .refreshable {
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
        VStack(alignment: .leading, spacing: Metrics.Space.five) {
            notices
            categories
            if model.products.isEmpty {
                emptyState
            } else {
                HomeOffersSection(model: model)
            }
            HomeBasicsSection(model: model)
            HomeRecentSection(model: model)
            footnote
        }
        .padding(.top, Metrics.Space.four)
        .padding(.bottom, Metrics.Space.six)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(AppColors.ink)
    }

    /// Hinweise zu Demo-, Offline- und Standort-Daten sowie Laden und Fehler; ohne Anlass steht hier nichts.
    @ViewBuilder private var notices: some View {
        DataNotice(model: model)
            .padding(.horizontal, Metrics.page)
        CatalogFeedback(model: model)
            .padding(.horizontal, Metrics.page)
        // Vorschau eines ungebuchten Anzeigenplatzes, nur mit Startargument im Demo-Modus (UI-Tests).
        if model.origin == .demo && LaunchFlags.arguments.contains("--preview-ad-slot") {
            AdSlot()
                .padding(.horizontal, Metrics.page)
        }
    }

    @ViewBuilder private var categories: some View {
        let entries = HomeCategories.entries(from: model.categories)
        if !entries.isEmpty {
            HomeCategories(entries: entries) { openCategory = $0 }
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

    @ViewBuilder private var footnote: some View {
        if !model.products.isEmpty || !model.basicSummaries.isEmpty {
            Text("Preise sind Beobachtungen und können im Markt abweichen.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .padding(.horizontal, Metrics.page)
        }
    }
}

#Preview("Start · Demo") {
    let model = PriceListModel(environment: .demo)
    NavigationStack { HomeScreen(model: model) }
        .task { await model.loadIfNeeded() }
}
