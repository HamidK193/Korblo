import PreisfuchsData
import SwiftUI

@main
struct PreisfuchsApp: App {
    @State private var model: PriceListModel

    init() {
        let environment = AppEnvironment.bootstrap()
        // Nur echte Beobachtungen werden für den Start ohne Netz gespeichert, Demodaten nie.
        let cache = environment.origin == .live ? PriceSnapshotCache.inCachesDirectory() : nil
        _model = State(initialValue: PriceListModel(environment: environment, snapshotCache: cache,
                                                    geocode: { await PostalCodeGeocoder.center(of: $0) }))
    }

    var body: some Scene {
        WindowGroup {
            RootTabView(model: model)
                .tint(AppColors.accent)
                .fontDesign(.rounded)
        }
    }
}
