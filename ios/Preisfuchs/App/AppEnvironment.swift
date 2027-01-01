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

    /// Körbe im Konto (eigene und gemeinsame); nil im Demo-Modus.
    var baskets: (any BasketSyncing)? = nil
    /// Gruppen für gemeinsame Körbe (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“); nil im Demo-Modus.
    var groups: (any GroupServicing)? = nil
    var plusStatus: (any PlusStatusServing)? = nil
    var plusAppleKey: String? = nil
    var plusSandboxPreview = false

    static let demo = AppEnvironment(origin: .demo, prices: DemoPriceService(), auth: nil)

    static func live(config: AppConfig, plusAppleKey: String? = nil, plusSandboxPreview: Bool = false) -> AppEnvironment {
        let client = SupabaseClientProvider.makeClient(config: config)
        let reports = SupabasePriceReportService(client: client, config: config)
        return AppEnvironment(
            origin: .live,
            prices: SupabasePriceService(client: client),
            auth: SupabaseAuthClient(client: client, config: config),
            reports: reports,
            feedback: reports,
            priceAlerts: SupabasePriceAlertService(client: client, config: config),
            baskets: SupabaseBasketService(client: client),
            groups: SupabaseGroupService(client: client, config: config),
            plusStatus: SupabasePlusService(config: config, session: SupabaseUserRequests.session(client: client)),
            plusAppleKey: plusAppleKey,
            plusSandboxPreview: plusSandboxPreview
        )
    }

    static func bootstrap(
        info: [String: Any] = Bundle.main.infoDictionary ?? [:],
        arguments: [String] = ProcessInfo.processInfo.arguments
    ) -> AppEnvironment {
        #if DEBUG
        if LaunchFlags.offerFeedAdPreview(in: arguments) {
            return AppEnvironment(origin: .demo, prices: OfferFeedPreviewPrices(), auth: nil)
        }
        #endif
        if arguments.contains("--demo-data") { return .demo }
        guard let config = AppConfig(info: info) else { return .demo }
        return .live(config: config, plusAppleKey: PlusPurchaseConfiguration.appleKey(info: info),
                     plusSandboxPreview: PlusPurchaseConfiguration.sandboxPreview(info: info))
    }
}
