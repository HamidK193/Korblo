import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing

@Suite("Katalogzeilen mit Produktfamilie")
struct CatalogFamilyTests {
    @Test("family_key und package werden gelesen, Dubletten zusammengeführt; ältere Zeilen ohne beide Felder")
    func decoding() throws {
        let json = #"""
        [
          {"article_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","product_id":"gtin_42143819","gtin":"42143819","name":"Mineralwasser still Saskia","category":"Getränke","package_size":"1.5l","has_price":false,"family_key":"saskia:still wasser","package":{"unit":"ml","count":1,"total":"1.5E+3","amount":"1.5E+3","original":"1.5l"}},
          {"article_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","product_id":"gtin_42376118","gtin":"42376118","name":"Mineralwasser Still Saskia","category":"Getränke","package_size":"1,5 l","has_price":true,"family_key":"saskia:still wasser","package":{"unit":"ml","count":1,"total":1500,"amount":1500}},
          {"article_id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","product_id":"second","name":"Sojadrink","category":"Getränke","package_size":"1 l","package":null}
        ]
        """#
        let entries = try PriceDecoding.makeDecoder().decode([CatalogEntry].self, from: Data(json.utf8))
        #expect(entries[0].familyKey == "saskia:still wasser")
        #expect(entries[0].sizeKey == "1500 ml")
        #expect(entries[1].sizeKey == "1500 ml")
        #expect(entries[2].familyKey == nil)
        #expect(entries[2].sizeKey == "1l")

        let merged = ProductFamilies.mergeDuplicates(entries) { $0.familyInfo(hasPrice: $0.hasPrice == true) }
        #expect(merged.map(\.name) == ["Mineralwasser Still Saskia", "Sojadrink"])
    }
}
