import Foundation
import PreisfuchsData
import Supabase

/// Kassenbon-Scan (docs/KASSENBON.md): Vorschau, Foto-Upload und Einreichen mit dem Token des Nutzers.
struct SupabaseReceiptService: ReceiptServicing {
    let client: SupabaseClient
    let config: AppConfig

    private var http: ReceiptHTTP {
        ReceiptHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                    transport: SupabaseUserRequests.transport)
    }

    func previewReceipt(lines: [String], retailerID: String?) async throws -> ReceiptPreview {
        try await http.preview(lines: lines, retailerID: retailerID)
    }

    func uploadReceiptPhoto(_ jpeg: Data) async throws -> String {
        try await http.uploadPhoto(jpeg)
    }

    func submitReceipt(_ submission: ReceiptSubmission) async throws -> UUID {
        try await http.submit(submission)
    }

    /// Wie die Filialsuche beim Preis melden, aber nur Filialen der gewählten Kette (`store_id` muss passen).
    func searchReceiptStores(retailerID: String, matching query: String) async throws -> [ReportStore] {
        let terms = ReportStoreSearch.terms(query)
        guard !terms.isEmpty else { return [] }
        var request = client.from("stores")
            .select("id,name,street,postcode,city,is_active")
            .eq("is_active", value: true)
            .eq("retailer_id", value: retailerID)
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
}

extension PriceListModel {
    /// Nur mit echter Datenbank; im Demo-Modus nil. Nutzt denselben Supabase-Client wie „Preis melden“.
    var receiptService: (any ReceiptServicing)? {
        guard let reports = reportService as? SupabasePriceReportService else { return nil }
        return SupabaseReceiptService(client: reports.client, config: reports.config)
    }

    /// Katalogsuche zum Ändern des Artikels (nur geprüfte Artikel); im Demo-Modus nil.
    var receiptArticleSearch: (any ArticleSearchServicing)? {
        guard canBrowseCatalog, let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else { return nil }
        return ArticleSearchService(config: config)
    }
}
