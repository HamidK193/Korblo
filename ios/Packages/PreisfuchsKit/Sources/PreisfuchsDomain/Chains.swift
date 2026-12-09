import Foundation

/// Eine Handelskette aus `data/chains.json` (docs/KETTEN.md).
public struct RetailerChain: Equatable, Sendable {
    /// Kennung in den Apps („aldi“ ist Aldi Süd, „netto“ ist Netto Marken-Discount).
    public let id: String
    /// Anzeigename („Netto“).
    public let name: String
    /// Kennung und Name in der Supabase-Tabelle `retailers`.
    public let retailerID: String
    public let retailerName: String
    /// Standardkette im Preisvergleich (Liste, Basics, Umkreis).
    public let isStandard: Bool
    /// Wortfolgen in der Schreibweise von `Chains.normalize`.
    public let aliases: [String]
    /// true: nur der ganze Name zählt („Müller“, nicht „Feinkost Müller“).
    public let wholeNameOnly: Bool
    /// OpenStreetMap brand:wikidata.
    public let wikidata: [String]

    public init(id: String, name: String, retailerID: String, retailerName: String,
                isStandard: Bool, aliases: [String], wholeNameOnly: Bool = false, wikidata: [String] = []) {
        self.id = id
        self.name = name
        self.retailerID = retailerID
        self.retailerName = retailerName
        self.isStandard = isStandard
        self.aliases = aliases
        self.wholeNameOnly = wholeNameOnly
        self.wikidata = wikidata
    }
}

/// Ketten-Tabelle wie `data/chains.json` (Quelle der Wahrheit). `ChainTableTests` vergleicht beide,
/// web/src/chains.test.ts ebenfalls. Gleiche Erkennung wie web/src/chains.ts und mobile/src/data/stores.ts.
public enum Chains {
    public static let all: [RetailerChain] = [
        RetailerChain(id: "lidl", name: "Lidl", retailerID: "lidl", retailerName: "Lidl",
                      isStandard: true, aliases: ["lidl"], wikidata: ["Q151954"]),
        RetailerChain(id: "aldi_nord", name: "Aldi Nord", retailerID: "aldi_nord", retailerName: "Aldi Nord",
                      isStandard: true, aliases: ["aldi nord"], wikidata: ["Q41171373"]),
        RetailerChain(id: "aldi", name: "Aldi Süd", retailerID: "aldi_sued", retailerName: "Aldi Süd",
                      isStandard: true, aliases: ["aldi sued", "aldi sud"], wikidata: ["Q41171672"]),
        RetailerChain(id: "rewe", name: "Rewe", retailerID: "rewe", retailerName: "Rewe",
                      isStandard: true, aliases: ["rewe", "rewe city", "rewe center", "rewe to go"]),
        RetailerChain(id: "edeka", name: "Edeka", retailerID: "edeka", retailerName: "Edeka",
                      isStandard: true, aliases: ["edeka", "e center", "edeka center", "e aktiv markt", "edeka xpress"]),
        RetailerChain(id: "kaufland", name: "Kaufland", retailerID: "kaufland", retailerName: "Kaufland",
                      isStandard: true, aliases: ["kaufland"]),
        RetailerChain(id: "penny", name: "Penny", retailerID: "penny", retailerName: "Penny",
                      isStandard: true, aliases: ["penny", "penny markt"]),
        RetailerChain(id: "netto", name: "Netto", retailerID: "netto_md", retailerName: "Netto Marken-Discount",
                      isStandard: true, aliases: ["netto marken discount", "netto md"], wikidata: ["Q879858"]),
        RetailerChain(id: "norma", name: "Norma", retailerID: "norma", retailerName: "Norma",
                      isStandard: true, aliases: ["norma"]),
        RetailerChain(id: "netto_dansk", name: "Netto (Stavenhagen)", retailerID: "netto_dansk", retailerName: "Netto (Stavenhagen)",
                      isStandard: false, aliases: ["netto stavenhagen", "netto aps"], wikidata: ["Q552652"]),
        RetailerChain(id: "globus", name: "Globus", retailerID: "globus", retailerName: "Globus",
                      isStandard: false, aliases: ["globus"]),
        RetailerChain(id: "marktkauf", name: "Marktkauf", retailerID: "marktkauf", retailerName: "Marktkauf",
                      isStandard: false, aliases: ["marktkauf"]),
        RetailerChain(id: "nahkauf", name: "nahkauf", retailerID: "nahkauf", retailerName: "nahkauf",
                      isStandard: false, aliases: ["nahkauf"]),
        RetailerChain(id: "tegut", name: "tegut", retailerID: "tegut", retailerName: "tegut",
                      isStandard: false, aliases: ["tegut", "tegut teo"]),
        RetailerChain(id: "famila", name: "famila", retailerID: "famila", retailerName: "famila",
                      isStandard: false, aliases: ["famila"]),
        RetailerChain(id: "hit", name: "HIT", retailerID: "hit", retailerName: "HIT",
                      isStandard: false, aliases: ["hit"]),
        RetailerChain(id: "dm", name: "dm-drogerie markt", retailerID: "dm", retailerName: "dm-drogerie markt",
                      isStandard: false, aliases: ["dm", "dm drogerie markt", "dm drogeriemarkt"]),
        RetailerChain(id: "rossmann", name: "Rossmann", retailerID: "rossmann", retailerName: "Rossmann",
                      isStandard: false, aliases: ["rossmann", "rossmann drogeriemarkt"]),
        RetailerChain(id: "mueller", name: "Müller", retailerID: "mueller", retailerName: "Müller",
                      isStandard: false, aliases: ["mueller", "mueller drogeriemarkt", "mueller drogerie"], wholeNameOnly: true),
        RetailerChain(id: "budni", name: "Budni", retailerID: "budni", retailerName: "Budni",
                      isStandard: false, aliases: ["budni", "budnikowsky"]),
        RetailerChain(id: "denns", name: "denn's Biomarkt", retailerID: "denns", retailerName: "denn's Biomarkt",
                      isStandard: false, aliases: ["denns", "denns biomarkt", "denn s biomarkt"]),
        RetailerChain(id: "alnatura", name: "Alnatura", retailerID: "alnatura", retailerName: "Alnatura",
                      isStandard: false, aliases: ["alnatura", "alnatura super natur markt"]),
        RetailerChain(id: "bio_company", name: "BIO COMPANY", retailerID: "bio_company", retailerName: "BIO COMPANY",
                      isStandard: false, aliases: ["bio company"]),
        RetailerChain(id: "basic", name: "basic", retailerID: "basic", retailerName: "basic",
                      isStandard: false, aliases: ["basic", "basic bio", "basic biomarkt", "basic bio supermarkt"], wholeNameOnly: true),
    ]

    /// Standardketten in der Reihenfolge der Tabelle (Anzeige und Gleichstand im Einkaufsplan).
    public static let standard: [RetailerChain] = all.filter(\.isStandard)

    /// Vergleichsschreibweise wie im Backend: klein, ä→ae, ö→oe, ü→ue, ß→ss, ohne Akzente, alles außer
    /// a–z und 0–9 wird zu einem Leerzeichen („Netto Marken-Discount“ → „netto marken discount“).
    public static func normalize(_ text: String) -> String {
        var value = text.lowercased()
        for (letter, replacement) in [("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")] {
            value = value.replacingOccurrences(of: letter, with: replacement)
        }
        value = value.folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX"))
        var result = ""
        var gap = false
        for scalar in value.unicodeScalars {
            let isLetterOrDigit = (97...122).contains(scalar.value) || (48...57).contains(scalar.value)
            guard isLetterOrDigit else {
                gap = true
                continue
            }
            if gap && !result.isEmpty { result.append(" ") }
            gap = false
            result.unicodeScalars.append(scalar)
        }
        return result
    }

    /// Bekannte Kette zu einem Händlernamen: die längste Wortfolge aus `aliases`, die als ganze Wörter im
    /// Namen steht (bei gleicher Länge die Kette weiter vorn). „Aldi“ und „Netto“ ohne Zusatz bleiben offen.
    public static func chain(forRetailer retailer: String) -> RetailerChain? {
        lookup(retailer).chain
    }

    /// Markt-Schlüssel eines Händlernamens: die Kennung der Kette, sonst der Name in Vergleichsschreibweise.
    /// Ein offener Name wie „Aldi“ bekommt nie die Kennung einer Kette (`aldi` ist Aldi Süd).
    public static func retailerKey(for retailer: String) -> String {
        lookup(retailer).key
    }

    /// Standardkette zu einem Händlernamen („ALDI SÜD“ → `aldi`), sonst nil.
    public static func standardID(for retailer: String) -> String? {
        guard let chain = chain(forRetailer: retailer), chain.isStandard else { return nil }
        return chain.id
    }

    public static func chain(id: String) -> RetailerChain? {
        all.first { $0.id == id }
    }

    /// Position unter den Standardketten; entscheidet bei Gleichstand im Einkaufsplan.
    public static func rank(of id: String) -> Int {
        standard.firstIndex { $0.id == id } ?? standard.count
    }

    /// Wenige verschiedene Händlernamen, aber viele Aufrufe (je Preis, Filter und Sortierung): Ergebnis merken.
    private static let cache = LookupCache()

    private static func lookup(_ retailer: String) -> Lookup {
        cache.value(for: retailer) { retailer in
            let name = Chains.normalize(retailer)
            let chain = Chains.match(name)
            let key = chain?.id ?? (Chains.chain(id: name) == nil ? name : "\(name) ohne zusatz")
            return Lookup(chain: chain, key: key)
        }
    }

    private static func match(_ name: String) -> RetailerChain? {
        guard !name.isEmpty else { return nil }
        let padded = " \(name) "
        var best: RetailerChain?
        var bestLength = 0
        for chain in all {
            for alias in chain.aliases {
                let hit = chain.wholeNameOnly ? name == alias : padded.contains(" \(alias) ")
                if hit && alias.count > bestLength {
                    best = chain
                    bestLength = alias.count
                }
            }
        }
        return best
    }
}

private struct Lookup: Sendable {
    let chain: RetailerChain?
    let key: String
}

private final class LookupCache: @unchecked Sendable {
    private let lock = NSLock()
    private var entries: [String: Lookup] = [:]

    func value(for retailer: String, compute: (String) -> Lookup) -> Lookup {
        lock.lock()
        defer { lock.unlock() }
        if let entry = entries[retailer] { return entry }
        let entry = compute(retailer)
        if entries.count >= 1_000 { entries.removeAll() }
        entries[retailer] = entry
        return entry
    }
}
