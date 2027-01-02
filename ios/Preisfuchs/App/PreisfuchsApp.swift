import PreisfuchsData
import SwiftUI

@main
struct PreisfuchsApp: App {
    #if KORBLO_PUSH_ENABLED
    @UIApplicationDelegateAdaptor(KorbloAppDelegate.self) private var appDelegate
    #endif
    @State private var model: PriceListModel
    @AppStorage(LanguagePreference.storageKey) private var languagePreference = LanguagePreference.system

    init() {
        StartTiming.markLaunch()
        #if DEBUG && targetEnvironment(simulator)
        if LaunchFlags.demoData, let mode = LaunchFlags.value(of: "--plus-paywall-fixture", in: LaunchFlags.arguments),
           let defaults = UserDefaults(suiteName: "korblo.ui.plus.\(UUID().uuidString)") {
            let environment = AppEnvironment(origin: .demo, prices: DemoPriceService(), auth: GroupBasketFixture(),
                                             plusStatus: PaywallStatusFixture(salesEnabled: mode != "paused"))
            _model = State(initialValue: PriceListModel(environment: environment, defaults: defaults,
                                                        simulatorPlusStore: PaywallStoreFixture(
                                                            trialTerm: mode == "monthly-trial" ? .month : .year)))
            AppRoot.prepareLaunch()
            return
        }
        #endif
        #if DEBUG
        if LaunchFlags.demoData, LaunchFlags.arguments.contains("--group-basket-fixture"),
           let defaults = UserDefaults(suiteName: "korblo.ui.group-baskets.\(UUID().uuidString)") {
            let fixture = GroupBasketFixture()
            let environment = AppEnvironment(origin: .demo, prices: DemoPriceService(), auth: fixture,
                                             baskets: fixture, groups: fixture)
            _model = State(initialValue: PriceListModel(environment: environment, defaults: defaults))
            AppRoot.prepareLaunch()
            return
        }
        #endif
        let environment = AppEnvironment.bootstrap()
        PushRegistration.shared.configure(service: environment.priceAlerts)
        // Nur echte Beobachtungen werden für den Start ohne Netz gespeichert, Demodaten nie.
        let cache = environment.origin == .live && !LaunchFlags.noPriceSnapshot ? PriceSnapshotCache.inCachesDirectory() : nil
        _model = State(initialValue: PriceListModel(environment: environment, snapshotCache: cache,
                                                    geocode: { await PostalCodeGeocoder.center(of: $0) }))
        // `--reset-onboarding` (UI-Tests, Screenshots): Einführung wieder zeigen.
        AppRoot.prepareLaunch()
    }

    var body: some Scene {
        WindowGroup {
            let language = LanguagePreference.isPreviewEnabled ? languagePreference.resolve() : .de
            // Überschriften stehen in Fredoka, Fließtext in der Systemschrift (kein `.fontDesign(.rounded)`).
            AppRoot(model: model)
                .environment(model.plus)
                .environment(\.appLanguage, language)
                .environment(\.locale, language.locale)
                .tint(AppColors.accent)
                // Die Schrift wächst mit der Systemeinstellung, aber nur bis zur größten Standardstufe –
                // wie die Android-App die Vergrößerung begrenzt, damit Karten und Kopfzeilen lesbar bleiben.
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
    }
}
