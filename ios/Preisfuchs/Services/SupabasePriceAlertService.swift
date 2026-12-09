import Foundation
import PreisfuchsData
import Supabase

/// Preisalarme (docs/PREISALARME.md) mit dem Token des angemeldeten Nutzers, wie der Kassenbon-Dienst.
struct SupabasePriceAlertService: PriceAlertServicing {
    let client: SupabaseClient
    let config: AppConfig

    private var http: PriceAlertHTTP {
        PriceAlertHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                       transport: SupabaseUserRequests.transport)
    }

    func loadAlerts() async throws -> [PriceAlert] {
        try await http.loadAlerts()
    }

    func createAlert(_ draft: PriceAlertDraft) async throws {
        try await http.createAlert(draft)
    }

    func updateMaxPrice(alertID: UUID, maxPrice: Decimal?) async throws {
        try await http.updateMaxPrice(alertID: alertID, maxPrice: maxPrice)
    }

    func markSeen(_ alerts: [PriceAlert]) async throws {
        try await http.markSeen(alerts)
    }

    func deleteAlert(id: UUID) async throws {
        try await http.deleteAlert(id: id)
    }

    func registerPushToken(_ token: String, platform: String) async throws {
        try await http.registerPushToken(token, platform: platform)
    }
}
