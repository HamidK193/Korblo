import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsData
import Testing

@Suite("Produktinfos aus Open Food Facts")
struct ProductDetailsTests {
    private let rowJSON = #"""
    [{"gtin":"4000417025005","nutriscore_grade":"e",
      "nutriments":{"energy-kcal_100g":539.4,"fat_100g":30.5,"saturated-fat_100g":18.2,"sugars_100g":56.3,"salt_100g":0.25},
      "labels_tags":["en:fair-trade","en:fairtrade-international","en:green-dot"],
      "allergens_tags":["en:milk","en:soybeans","en:unknown"],"traces_tags":["en:nuts"],
      "ingredients_text":" Zucker, Kakaobutter, Vollmilchpulver ","generic_name":"Vollmilchschokolade"}]
    """#

    @Test("Tags werden übersetzt, Nährwerte je 100 g mit eingerückten Unterzeilen")
    func mapping() throws {
        let row = try #require(try JSONDecoder().decode([ProductDetails.Row].self, from: Data(rowJSON.utf8)).first)
        let details = ProductDetails(row: row)
        #expect(details.genericName == "Vollmilchschokolade")
        #expect(details.nutriScore == "E")
        #expect(details.labels == ["Fairtrade"])
        #expect(details.allergens == ["Milch", "Soja"])
        #expect(details.traces == ["Schalenfrüchte"])
        #expect(details.ingredients == "Zucker, Kakaobutter, Vollmilchpulver")
        let rows = details.nutrition.map { [$0.label, $0.value.replacingOccurrences(of: "\u{00a0}", with: " "), $0.indented ? "1" : "0"] }
        #expect(rows == [
            ["Energie", "539 kcal", "0"],
            ["Fett", "30,5 g", "0"],
            ["davon gesättigte Fettsäuren", "18,2 g", "1"],
            ["davon Zucker", "56,3 g", "1"],
            ["Salz", "0,25 g", "0"],
        ])
        #expect(!details.isEmpty)
    }

    @Test("Laden: erst Barcode des Artikels, dann off_products; ohne Barcode nil")
    func loading() async throws {
        let config = try #require(AppConfig(info: ["PFSupabaseHost": "example.supabase.co", "PFSupabaseAnonKey": "anon-example"]))
        let articleJSON = #"[{"gtin":"4000417025005"}]"#
        let detailJSON = rowJSON
        let service = ArticleSearchService(config: config, transport: { request in
            let url = try #require(request.url?.absoluteString)
            let body = url.contains("public_catalog_articles") ? articleJSON : detailJSON
            if url.contains("off_products") { #expect(url.contains("gtin=eq.4000417025005")) }
            let requestURL = try #require(request.url)
            let response = try #require(
                HTTPURLResponse(url: requestURL, statusCode: 200, httpVersion: nil, headerFields: nil))
            return (Data(body.utf8), response)
        })
        let articleID = try #require(UUID(uuidString: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"))
        let details = try await service.productDetails(articleID: articleID)
        #expect(details?.genericName == "Vollmilchschokolade")

        let noBarcode = ArticleSearchService(config: config, transport: { request in
            let requestURL = try #require(request.url)
            let response = try #require(
                HTTPURLResponse(url: requestURL, statusCode: 200, httpVersion: nil, headerFields: nil))
            return (Data(#"[{"gtin":null}]"#.utf8), response)
        })
        #expect(try await noBarcode.productDetails(articleID: articleID) == nil)
    }
}
