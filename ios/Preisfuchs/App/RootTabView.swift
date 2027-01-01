import PreisfuchsDomain
import SwiftUI

/// Tabs der App. Der Rohwert ist der sichtbare Name (docs/BRANDING.md: Start · Suche · Angebote · Korb · Profil);
/// der Fall `list` behält seinen internen Namen, sichtbar heißt er seit 12.12.2026 „Korb“.
enum AppTab: String, CaseIterable, Hashable {
    case home = "Start", search = "Suche", offers = "Angebote", list = "Korb", profile = "Profil"
}

struct RootTabView: View {
    @Bindable var model: PriceListModel
    @Environment(\.appLanguage) private var language
    @Environment(\.scenePhase) private var scenePhase
    @State private var resumesOfferFeedAd = false
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = LocationPreference.defaultRadiusKM

    /// Darstellung dieses Starts: Startargument (Screenshots in CI) vor der gespeicherten Wahl.
    private var effectiveAppearance: String { LaunchFlags.appearance?.rawValue ?? appearance }

    var body: some View {
        TabView(selection: $model.selectedTab) {
            NavigationStack { HomeScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label(language.text(Wording.tabHome), systemImage: "house") }.tag(AppTab.home)
            NavigationStack { SearchScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label(language.text(Wording.tabSearch), systemImage: "magnifyingglass") }.tag(AppTab.search)
            NavigationStack { OffersScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label(language.text(Wording.tabOffers), systemImage: "tag") }.tag(AppTab.offers)
            NavigationStack { ListScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label(language.text(Wording.basket), systemImage: "basket") }.tag(AppTab.list)
                // Anzahl verschiedener Artikel im Korb (nicht die Summe der Mengen), wie in der Android-App.
                .badge(model.shoppingIDs.count)
            NavigationStack { ProfileScreen(model: model) }
                .korbloTabBar()
                .tabItem { Label(language.text(Wording.tabProfile), systemImage: "person") }.tag(AppTab.profile)
                // Neue Treffer von Preisalarmen (ungelesen, bis „Mitteilungen“ geöffnet wird).
                .badge(model.priceAlerts.unreadCount)
        }
        .tint(AppColors.accent)
        // Kein Hinweis-Streifen über der Tab-Ansicht (er überdeckte die Kopfzeilen): Demo-, Offline- und
        // Standort-Hinweise stehen als `DataNotice` im Inhalt der Screens.
        .sheet(item: $model.selectedProduct) { product in
            // Ganze Produktseite wie in der Android-App, kein halbhohes Blatt.
            ProductDetailSheet(model: model, product: model.products.first { $0.id == product.id } ?? product)
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
        }
        .task {
            if let tab = LaunchFlags.startTab { model.selectedTab = tab }
        }
        // Alle Preise erst nach Start (`start_page`), mit PLZ also etwas später; ohne PLZ gleich.
        .task { await model.loadAfterStart(hasPostalCode: LocationPreference(postalCode: postalCode, radiusKM: radiusKM) != nil) }
        .task { await model.loadCatalogCategories() }
        .task { await model.loadBasicSummaries() }
        .task { await model.account.observe() }
        .onChange(of: model.account.user?.id, initial: true) { model.plus.accountChanged() }
        .task(id: scenePhase == .active ? model.account.user?.id : nil) {
            if scenePhase == .active { await model.observeBasketAccount() }
        }
        // Preisalarme gehören zum Konto: nach An- und Abmelden neu laden bzw. leeren; sobald Preise geladen sind,
        // werden Gerätealarme einmal ins Konto übernommen (Produktnamen kommen aus den geladenen Preisen).
        .task(id: "\(model.account.user?.id.uuidString ?? "-")|\(model.loadedAt == nil ? 0 : 1)") {
            await model.syncPriceAlarms(accountChanged: true)
        }
        // PLZ und Umkreis aus dem Standort-Blatt: Märkte im Umkreis laden, sobald sich die Wahl ändert.
        .task(id: "\(postalCode)|\(radiusKM)") {
            await model.updateLocation(postalCode: postalCode, radiusKM: radiusKM)
        }
        // Start aus einer Abfrage (`start_page`), sobald die PLZ-Mitte da ist; neu bei anderem Umkreis oder anderen Märkten.
        .task(id: model.startPageQuery) {
            await model.loadStartPage()
        }
        .onChange(of: scenePhase) {
            if OfferFeedCampaign.booked != nil, scenePhase == .background {
                resumesOfferFeedAd = true
                model.plus.invalidateOfferFeedAdStatus()
                model.groups.invalidateOfferFeedAd()
            }
            // Auch nach Erlaubnis-Dialogen und Kontrollzentrum: neu laden nur bei Daten älter als 30 Minuten
            // (`refreshIfStale`); Ziehen zum Aktualisieren lädt jederzeit.
            if scenePhase == .active {
                if resumesOfferFeedAd {
                    resumesOfferFeedAd = false
                    if OfferFeedCampaign.booked?.canStillRun(at: .now) == true {
                        model.plus.refreshOfferFeedAdStatus()
                    }
                }
                model.checkPriceAlarms()
                Task { await model.refreshIfStale() }
                Task { await model.syncPriceAlarms() }
            }
        }
        // Erstes Bild schon in der gewählten Darstellung; das Fenster sorgt dafür, dass
        // „Automatisch“ ohne Neustart wieder dem System folgt (AppearancePreference.apply).
        .preferredColorScheme((AppearancePreference(rawValue: effectiveAppearance) ?? .system).colorScheme)
        .onChange(of: appearance, initial: true) { AppearancePreference.apply(effectiveAppearance) }
    }
}
