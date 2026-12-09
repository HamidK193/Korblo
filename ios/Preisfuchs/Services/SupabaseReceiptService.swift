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

    /// Wie die Filialsuche beim Preis melden, aber nur Filialen der gewählten Händler (`store_id` muss passen).
    /// Jede Filiale kommt mit ihrem Händler zurück; bei Netto bestimmt sie die Firma.
    func searchReceiptStores(retailerIDs: [String], matching query: String) async throws -> [ReceiptStore] {
        let terms = ReportStoreSearch.terms(query)
        guard !terms.isEmpty, !retailerIDs.isEmpty else { return [] }
        var request = client.from("stores")
            .select("id,name,street,postcode,city,is_active,retailer_id")
            .eq("is_active", value: true)
            .in("retailer_id", values: retailerIDs)
        for term in terms {
            request = request.or(ReportStoreSearch.filter(for: term))
        }
        let response = try await request
            .order("postcode")
            .order("name")
            .limit(ReportStoreSearch.limit)
            .execute()
        return try JSONDecoder().decode([ReceiptStore].self, from: response.data).filter(\.store.isActive)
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
