import Foundation
import PreisfuchsDomain
import Testing

/// Kassenbon bei Netto: welche Firma? Gleiche Fälle wie Web und Android (`data/fixtures/receipt-netto-cases.json`,
/// docs/KASSENBON.md).
@Suite("Kassenbon: welcher Netto?")
struct ReceiptNettoTests {
    @Test("Jeder Fall aus data/fixtures/receipt-netto-cases.json")
    func sharedCases() throws {
        let file = try JSONDecoder().decode(NettoCaseFile.self, from: RepoFiles.data("data/fixtures/receipt-netto-cases.json"))
        #expect(file.cases.count > 10)
        for item in file.cases {
            let detection = ReceiptNetto.detect(lines: item.lines)
            let serverMember = ReceiptNetto.isMember(item.server)
            #expect((detection.isNetto || serverMember) == item.netto, "\(item.name)")
            let initial = ReceiptNetto.initialChoice(retailerID: item.server, retailerHint: item.server, lines: item.lines)
            if item.netto {
                #expect(initial == ReceiptNetto.Choice(chain: ReceiptNetto.chainID, member: item.member), "\(item.name)")
            } else {
                #expect(initial == ReceiptNetto.Choice(chain: item.server, member: nil), "\(item.name)")
            }
            // Wählt der Nutzer selbst Netto, gilt dieselbe Firma.
            #expect(ReceiptNetto.member(lines: item.lines, serverHint: item.server) == item.member, "\(item.name)")
        }
    }

    @Test("Jede Firma wird erkannt, „Netto“ allein fragt")
    func detection() {
        #expect(ReceiptNetto.initialChoice(retailerID: nil, retailerHint: nil, lines: ["NETTO", "Marken-Discount"])
                == ReceiptNetto.Choice(chain: "netto", member: "netto_md"))
        #expect(ReceiptNetto.initialChoice(retailerID: "netto_dansk", retailerHint: "netto_dansk", lines: ["NETTO ApS & Co. KG"])
                == ReceiptNetto.Choice(chain: "netto", member: "netto_dansk"))
        #expect(ReceiptNetto.initialChoice(retailerID: nil, retailerHint: nil, lines: ["Netto", "Milch 1,19 A"])
                == ReceiptNetto.Choice(chain: "netto", member: nil))
        #expect(ReceiptNetto.detect(lines: ["Maxhütte-Haidhof"]) == ReceiptNetto.Detection(isNetto: false, members: ["netto_md"]))
        #expect(ReceiptNetto.retailerID(choice: "netto", member: nil) == "netto")
        #expect(ReceiptNetto.memberTitle("netto_dansk") == "Netto mit Hund (Stavenhagen)")
        #expect(ReceiptNetto.memberTitle("netto_md") == "Netto Marken-Discount")
    }

    @Test("Die gewählte Filiale entscheidet die Firma")
    func storeDecides() {
        #expect(ReceiptNetto.retailerID(choice: "netto", member: "netto_md", storeRetailerID: "netto_dansk") == "netto_dansk")
        #expect(ReceiptNetto.retailerID(choice: "netto", member: nil, storeRetailerID: "netto_md") == "netto_md")
        #expect(ReceiptNetto.retailerID(choice: "netto", member: "netto_dansk") == "netto_dansk")
        #expect(ReceiptNetto.retailerID(choice: "netto", member: nil, storeRetailerID: "lidl") == "netto")
        #expect(ReceiptNetto.retailerID(choice: "lidl", member: "netto_md", storeRetailerID: "netto_md") == "lidl")
        #expect(ReceiptNetto.retailerID(choice: nil, member: nil) == nil)
        // Filialsuche: ohne Firma beide, mit Firma nur ihre, sonst die Kette.
        #expect(ReceiptNetto.storeRetailerIDs(choice: "netto", member: nil) == ["netto_md", "netto_dansk"])
        #expect(ReceiptNetto.storeRetailerIDs(choice: "netto", member: "netto_dansk") == ["netto_dansk"])
        #expect(ReceiptNetto.storeRetailerIDs(choice: "rewe", member: nil) == ["rewe"])
        #expect(ReceiptNetto.storeRetailerIDs(choice: nil, member: nil).isEmpty)
    }
}

private struct NettoCaseFile: Decodable {
    let cases: [NettoCase]
}

private struct NettoCase: Decodable {
    let name: String
    let lines: [String]
    let server: String?
    let netto: Bool
    let member: String?
}
