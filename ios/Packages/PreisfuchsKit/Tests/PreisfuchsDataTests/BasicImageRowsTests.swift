import Foundation
import PreisfuchsData
import Testing

@Suite("Basics-Bilder aus der Datenbank")
struct BasicImageRowsTests {
    private let base = "https://x.supabase.co/storage/v1/object/public/packshots/ki"

    @Test("Zeilen werden zu Detail- und Kartenbild")
    func parsesRows() throws {
        let json = """
        [{"basic_type":"butter_250","image_url":"\(base)/basic-butter_250-rbasics-20261211.jpg",
          "thumb_url":"\(base)/basic-butter_250-rbasics-20261211-400.jpg"}]
        """
        let images = try BasicImageRows.parse(Data(json.utf8))
        #expect(images["butter_250"]?.full.absoluteString == "\(base)/basic-butter_250-rbasics-20261211.jpg")
        #expect(images["butter_250"]?.thumb.absoluteString == "\(base)/basic-butter_250-rbasics-20261211-400.jpg")
        #expect(images["milk_35"] == nil)
    }

    @Test("Ungültige Zeilen fallen weg")
    func dropsInvalidRows() throws {
        let json = """
        [{"basic_type":"bad id","image_url":"\(base)/a.jpg","thumb_url":"\(base)/a-400.jpg"},
         {"basic_type":"milk_35","image_url":"http://unsicher.example/m.jpg","thumb_url":"\(base)/m-400.jpg"},
         {"basic_type":"eggs_10","image_url":"\(base)/e.jpg","thumb_url":null}]
        """
        #expect(try BasicImageRows.parse(Data(json.utf8)).isEmpty)
    }
}
