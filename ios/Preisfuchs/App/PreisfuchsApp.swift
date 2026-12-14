import PreisfuchsData
import SwiftUI

@main
struct PreisfuchsApp: App {
    /// Nur für den APNs-Token der Preisalarme (vorbereitet, `PushRegistration`).
    @UIApplicationDelegateAdaptor(KorbloAppDelegate.self) private var appDelegate
    @State private var model: PriceListModel

    init() {
        StartTiming.markLaunch()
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
            // Überschriften stehen in Fredoka, Fließtext in der Systemschrift (kein `.fontDesign(.rounded)`).
            AppRoot(model: model)
                .tint(AppColors.accent)
                // Die Schrift wächst mit der Systemeinstellung, aber nur bis zur größten Standardstufe –
                // wie die Android-App die Vergrößerung begrenzt, damit Karten und Kopfzeilen lesbar bleiben.
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
    }
}
