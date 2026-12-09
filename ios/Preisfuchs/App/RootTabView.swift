import PreisfuchsDomain
import SwiftUI

enum AppTab: String, CaseIterable, Hashable {
    case home = "Start", search = "Suche", offers = "Angebote", list = "Liste", profile = "Profil"
}

struct RootTabView: View {
    @Bindable var model: PriceListModel
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = LocationPreference.defaultRadiusKM

    var body: some View {
        TabView(selection: $model.selectedTab) {
            NavigationStack { HomeScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label("Start", systemImage: "house") }.tag(AppTab.home)
            NavigationStack { SearchScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label("Suche", systemImage: "magnifyingglass") }.tag(AppTab.search)
            NavigationStack { OffersScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label("Angebote", systemImage: "tag") }.tag(AppTab.offers)
            NavigationStack { ListScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label("Liste", systemImage: "basket") }.tag(AppTab.list)
            NavigationStack { ProfileScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label("Profil", systemImage: "person.crop.circle") }.tag(AppTab.profile)
                // Neue Treffer von Preisalarmen (ungelesen, bis „Alarme“ geöffnet wird).
                .badge(model.priceAlerts.unreadCount)
        }
        .tint(AppColors.accent)
        .safeAreaInset(edge: .top, spacing: 0) { DataNotice(model: model) }
        .sheet(item: $model.selectedProduct) { product in
            ProductDetailSheet(model: model, product: model.products.first { $0.id == product.id } ?? product)
                .presentationDetents([.fraction(0.6), .large])
                .presentationDragIndicator(.visible)
        }
        .task { await model.loadIfNeeded() }
        .task { await model.loadCatalogCategories() }
        .task { await model.loadBasicSummaries() }
        .task { await model.account.observe() }
        // Preisalarme gehören zum Konto: nach An- und Abmelden neu laden bzw. leeren; sobald Preise geladen sind,
        // werden Gerätealarme einmal ins Konto übernommen (Produktnamen kommen aus den geladenen Preisen).
        .task(id: "\(model.account.user?.id.uuidString ?? "-")|\(model.loadedAt == nil ? 0 : 1)") {
            await model.syncPriceAlarms(accountChanged: true)
        }
        // PLZ und Umkreis aus dem Standort-Blatt: Märkte im Umkreis laden, sobald sich die Wahl ändert.
        .task(id: "\(postalCode)|\(radiusKM)") {
            await model.updateLocation(postalCode: postalCode, radiusKM: radiusKM)
        }
        .onChange(of: scenePhase) {
            // Auch nach Erlaubnis-Dialogen und Kontrollzentrum: neu laden nur bei Daten älter als 30 Minuten
            // (`refreshIfStale`); Ziehen zum Aktualisieren lädt jederzeit.
            if scenePhase == .active {
                model.checkPriceAlarms()
                Task { await model.refreshIfStale() }
                Task { await model.syncPriceAlarms() }
            }
        }
        // Erstes Bild schon in der gewählten Darstellung; das Fenster sorgt dafür, dass
        // „Automatisch“ ohne Neustart wieder dem System folgt (AppearancePreference.apply).
        .preferredColorScheme((AppearancePreference(rawValue: appearance) ?? .system).colorScheme)
        .onChange(of: appearance, initial: true) { AppearancePreference.apply(appearance) }
    }
}
