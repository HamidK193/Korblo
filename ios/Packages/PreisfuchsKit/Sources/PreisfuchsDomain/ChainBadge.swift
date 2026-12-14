import Foundation

/// Ersatz für ein Markt-Logo, solange die Datenbank keins liefert oder ohne Netz: Kürzel in Kettenfarbe.
/// Gleiche Werte wie mobile/src/data/chain-badges.ts (Farben der Logos; Schrift mit mindestens 4,5:1 Kontrast).
public struct ChainBadge: Equatable, Sendable {
    /// Höchstens 2 Zeichen, für kleine Kacheln.
    public let short: String
    /// Höchstens 6 Zeichen, für Kacheln ab 44 pt.
    public let label: String
    /// Hintergrund und Schrift als 0xRRGGBB.
    public let background: UInt32
    public let foreground: UInt32

    public init(short: String, label: String, background: UInt32, foreground: UInt32) {
        self.short = short
        self.label = label
        self.background = background
        self.foreground = foreground
    }

    /// Kürzel der Kette (Kennung wie in `Chains`); nil für Ketten ohne eigene Farben.
    public static func badge(forChain id: String) -> ChainBadge? { table[id] }

    static let table: [String: ChainBadge] = [
        "lidl": ChainBadge(short: "Li", label: "Lidl", background: 0x0050AA, foreground: 0xFFF000),
        "aldi": ChainBadge(short: "AS", label: "ALDI S", background: 0x00005F, foreground: 0xFFFFFF),
        "aldi_nord": ChainBadge(short: "AN", label: "ALDI N", background: 0xFFFFFF, foreground: 0x202878),
        "rewe": ChainBadge(short: "Re", label: "REWE", background: 0xCC071E, foreground: 0xFFFFFF),
        "edeka": ChainBadge(short: "E", label: "EDEKA", background: 0x027ABF, foreground: 0xFFFFFF),
        "kaufland": ChainBadge(short: "K", label: "Kaufl.", background: 0xFFFFFF, foreground: 0xE00810),
        "penny": ChainBadge(short: "P", label: "PENNY", background: 0xCD1414, foreground: 0xFFFFFF),
        "netto": ChainBadge(short: "N", label: "Netto", background: 0xFFE000, foreground: 0xB0000F),
        "norma": ChainBadge(short: "No", label: "NORMA", background: 0xFFCC33, foreground: 0xA00010),
        "combi": ChainBadge(short: "Co", label: "combi", background: 0xE30613, foreground: 0xFFFFFF),
    ]
}
