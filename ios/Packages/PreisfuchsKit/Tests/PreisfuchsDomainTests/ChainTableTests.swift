import Foundation
import PreisfuchsDomain
import Testing

/// `Chains` muss `data/chains.json` entsprechen; die Erkennung prüft dieselben Fälle wie Web und Android
/// (`data/fixtures/chain-cases.json`, docs/KETTEN.md).
@Suite("Ketten-Tabelle")
struct ChainTableTests {
    @Test("Swift-Tabelle gleich data/chains.json")
    func sameTableAsJSON() throws {
        let file = try JSONDecoder().decode(ChainFile.self, from: RepoFiles.data("data/chains.json"))
        #expect(file.version == 2)
        let expected = file.chains.map { entry in
            RetailerChain(
                id: entry.id, name: entry.name, retailerID: entry.retailerId, retailerName: entry.retailerName,
                isStandard: entry.standard, aliases: entry.aliases,
                wholeNameOnly: entry.wholeNameOnly ?? false, wikidata: entry.wikidata ?? [],
                members: (entry.members ?? []).map { member in
                    ChainMember(retailerID: member.retailerId, retailerName: member.retailerName,
                                aliases: member.aliases, wikidata: member.wikidata ?? [])
                }
            )
        }
        #expect(Chains.all == expected)
        #expect(Chains.standard.map(\.id) == ["lidl", "aldi_nord", "aldi", "rewe", "edeka", "kaufland", "penny", "netto", "norma", "combi"])
    }

    @Test("Wortfolgen stehen in Vergleichsschreibweise")
    func aliasesAreNormalized() {
        for alias in Chains.all.flatMap({ $0.aliases + $0.members.flatMap(\.aliases) }) {
            #expect(Chains.normalize(alias) == alias, "\(alias)")
        }
        #expect(Chains.normalize("Netto Marken-Discount") == "netto marken discount")
        #expect(Chains.normalize("  ALDI SÜD ") == "aldi sued")
        #expect(Chains.normalize("denn's Biomarkt") == "denn s biomarkt")
        #expect(Chains.normalize("Müller & Söhne · Straße") == "mueller soehne strasse")
        #expect(Chains.normalize("Café Crème") == "cafe creme")
    }

    @Test("Erkennung wie Web und Android (data/fixtures/chain-cases.json)")
    func sharedDetectionCases() throws {
        let file = try JSONDecoder().decode(ChainCaseFile.self, from: RepoFiles.data("data/fixtures/chain-cases.json"))
        #expect(!file.cases.isEmpty)
        for entry in file.cases {
            #expect(Chains.chain(forRetailer: entry.retailer)?.id == entry.chain, "\(entry.retailer)")
            #expect(Chains.memberID(forRetailer: entry.retailer) == entry.member, "\(entry.retailer)")
            #expect(Chains.standardID(for: entry.retailer) == entry.standard, "\(entry.retailer)")
        }
    }

    @Test("Netto: zwei Händler, eine Kette; Märkte im Umkreis je Händler (docs/KETTEN.md)")
    func nettoMembers() throws {
        let netto = try #require(Chains.chain(id: "netto"))
        #expect(netto.name == "Netto")
        #expect(netto.retailerID == nil)
        #expect(netto.members.map(\.retailerID) == ["netto_md", "netto_dansk"])
        #expect(Chains.chain(id: "netto_dansk") == nil)
        #expect(Chains.chain(forRetailer: "netto_dansk")?.id == "netto")
        #expect(Chains.nearbyKeys(forStores: ["Lidl", "Netto (Stavenhagen)", "dm-drogerie markt"])
            == ["lidl", "netto", "netto:netto_dansk"])
        #expect(Chains.nearbyKeys(forStores: ["Netto"]) == ["netto"])
    }

    @Test("Meine Märkte: gewählte Ketten beschränken die Märkte im Umkreis")
    func scopeKeysForSelectedChains() {
        // Ohne Auswahl bleibt der Umkreis, ohne beides gibt es keine Einschränkung.
        #expect(Chains.scopeKeys(nearby: nil, selected: nil) == nil)
        #expect(Chains.scopeKeys(nearby: ["lidl", "rewe"], selected: nil) == ["lidl", "rewe"])
        // Ohne Standort: die gewählten Ketten mit allen ihren Händlern.
        #expect(Chains.scopeKeys(nearby: nil, selected: ["lidl", "netto"])
            == ["lidl", "netto", "netto:netto_md", "netto:netto_dansk"])
        // Mit Standort: nur gewählte Ketten, die auch im Umkreis sind (Netto je Händler).
        #expect(Chains.scopeKeys(nearby: ["lidl", "rewe", "netto", "netto:netto_md"], selected: ["netto", "aldi"])
            == ["netto", "netto:netto_md"])
        #expect(Chains.keys(forChains: ["unbekannt"]).isEmpty)
        #expect(Chains.isNearby(retailer: "Lidl", in: Chains.scopeKeys(nearby: nil, selected: ["lidl"])))
        #expect(!Chains.isNearby(retailer: "Rewe", in: Chains.scopeKeys(nearby: nil, selected: ["lidl"])))
    }
}

private struct ChainFile: Decodable {
    struct Entry: Decodable {
        let id: String
        let name: String
        struct Member: Decodable {
            let retailerId: String
            let retailerName: String
            let aliases: [String]
            let wikidata: [String]?
        }

        let retailerId: String?
        let retailerName: String?
        let standard: Bool
        let aliases: [String]
        let wholeNameOnly: Bool?
        let wikidata: [String]?
        let members: [Member]?
    }

    let version: Int
    let chains: [Entry]
}

private struct ChainCaseFile: Decodable {
    struct Case: Decodable {
        let retailer: String
        let chain: String?
        /// Händler einer Kette mit `members`; fehlt = nil.
        let member: String?
        let standard: String?
    }

    let cases: [Case]
}
