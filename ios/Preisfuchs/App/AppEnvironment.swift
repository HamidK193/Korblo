import Foundation
import PreisfuchsData

struct AppEnvironment: Sendable {
    let origin: DataOrigin
    let prices: any PriceServicing
    let auth: (any PreisfuchsData.AuthClient)?
    var reports: (any PriceReportServicing)? = nil
    var feedback: (any ProductFeedbackServicing)? = nil
    /// Preisalarme auf dem Server (docs/PREISALARME.md); nil im Demo-Modus.
    var priceAlerts: (any PriceAlertServicing)? = nil

    var baskets: SupabaseBasketService? = nil

    static let demo = AppEnvironment(origin: .demo, prices: DemoPriceService(), auth: nil)

    static func live(config: AppConfig) -> AppEnvironment {
        let client = SupabaseClientProvider.makeClient(config: config)
        let reports = SupabasePriceReportService(client: client, config: config)
        return AppEnvironment(
            origin: .live,
            prices: SupabasePriceService(client: client),
            auth: SupabaseAuthClient(client: client, config: config),
            reports: reports,
            feedback: reports,
            priceAlerts: SupabasePriceAlertService(client: client, config: config),
            baskets: SupabaseBasketService(client: client)
        )
    }

    static func bootstrap(
        info: [String: Any] = Bundle.main.infoDictionary ?? [:],
        arguments: [String] = ProcessInfo.processInfo.arguments
    ) -> AppEnvironment {
        if arguments.contains("--demo-data") { return .demo }
        guard let config = AppConfig(info: info) else { return .demo }
        return .live(config: config)
    }
}
