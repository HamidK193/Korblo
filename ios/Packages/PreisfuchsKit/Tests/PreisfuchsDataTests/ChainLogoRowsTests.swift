import Foundation
import PreisfuchsData
import Testing

@Suite("Markt-Logos aus der Datenbank")
struct ChainLogoRowsTests {
    private let base = "https://x.supabase.co/storage/v1/object/public/logos"

    @Test("Zeilen werden zu Logo-Adressen je Kette")
    func parsesRows() throws {
        let json = """
        [{"chain_id":"lidl","logo_url":"\(base)/lidl.png"},
         {"chain_id":"aldi_nord","logo_url":"\(base)/aldi_nord.png"}]
        """
        let logos = try ChainLogoRows.parse(Data(json.utf8))
        #expect(logos["lidl"]?.absoluteString == "\(base)/lidl.png")
        #expect(logos["aldi_nord"]?.absoluteString == "\(base)/aldi_nord.png")
        #expect(logos["rewe"] == nil)
    }

    @Test("Unbekannte Ketten, unsichere und fehlende Adressen fallen weg")
    func dropsInvalidRows() throws {
        let json = """
        [{"chain_id":"hofladen","logo_url":"\(base)/hofladen.png"},
         {"chain_id":"Lidl","logo_url":"\(base)/lidl.png"},
         {"chain_id":"rewe","logo_url":"http://unsicher.example/rewe.png"},
         {"chain_id":"edeka","logo_url":null},
         {"chain_id":null,"logo_url":"\(base)/x.png"}]
        """
        #expect(try ChainLogoRows.parse(Data(json.utf8)).isEmpty)
    }

    @Test("Keine Liste ist ein Fehler, damit die gespeicherte Liste bleibt")
    func rejectsOtherShapes() {
        #expect(throws: (any Error).self) { try ChainLogoRows.parse(Data(#"{"message":"not found"}"#.utf8)) }
    }
}
