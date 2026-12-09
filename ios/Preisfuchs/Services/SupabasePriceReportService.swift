import Foundation
import PreisfuchsData
import Supabase

struct SupabasePriceReportService: PriceReportServicing, ProductFeedbackServicing {
    let client: SupabaseClient
    let config: AppConfig

    /// Server-side store search (about 30,000 active stores): every word must match name, street,
    /// city or the start of the postcode; at most `ReportStoreSearch.limit` rows.
    func searchActiveStores(matching query: String) async throws -> [ReportStore] {
        let terms = ReportStoreSearch.terms(query)
        guard !terms.isEmpty else { return [] }
        var request = client.from("stores")
            .select("id,name,street,postcode,city,is_active")
            .eq("is_active", value: true)
        for term in terms {
            request = request.or(ReportStoreSearch.filter(for: term))
        }
        let response = try await request
            .order("postcode")
            .order("name")
            .limit(ReportStoreSearch.limit)
            .execute()
        return try JSONDecoder().decode([ReportStore].self, from: response.data).filter(\.isActive)
    }

    func submit(_ payload: PriceReportPayload) async throws -> PriceReportReceipt {
        let http = PriceReportHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                                   transport: SupabaseUserRequests.transport)
        return try await http.submit(payload)
    }

    /// Korrektur melden: optional photo into `feedback-photos`, then RPC `send_product_feedback`.
    func send(_ draft: ProductFeedbackDraft, photo: ProductFeedbackPhoto?) async throws -> ProductFeedbackReceipt {
        let http = ProductFeedbackHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                                       transport: SupabaseUserRequests.transport)
        return try await http.send(draft, photo: photo)
    }
}
