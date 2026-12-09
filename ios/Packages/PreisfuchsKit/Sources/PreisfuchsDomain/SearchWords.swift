import Foundation

/// Suchwörter treffen Wortteile, keine beliebigen Buchstabenfolgen: „cola“ findet „Cola“,
/// „Coca-Cola“ und „Colabier“ (Wortanfang) sowie das Ende zusammengesetzter Wörter mit mindestens
/// drei Zeichen davor und höchstens -n/-s danach („milch“ → „Vollmilch“, „tomate“ → „Cherrytomaten“),
/// aber nicht „Chocolate“ oder „Rucola“. Gleiche Regel wie `catalog_page` in Supabase.
public enum SearchWords {
    /// Wörter aus Buchstaben und Ziffern; alles andere trennt („Coca-Cola“ → „Coca“, „Cola“).
    public static func split(_ text: String) -> [Substring] {
        text.split(whereSeparator: { !$0.isLetter && !$0.isNumber })
    }

    /// Jedes Suchwort trifft mindestens ein Wort. Beide Seiten gleich normalisiert übergeben.
    public static func matches(_ terms: [Substring], in words: [Substring]) -> Bool {
        terms.allSatisfy { term in words.contains { matches(term, word: $0) } }
    }

    static func matches(_ term: Substring, word: Substring) -> Bool {
        if word.hasPrefix(term) { return true }
        return ["", "n", "s"].contains { ending in
            let tail = String(term) + ending
            return word.count >= tail.count + 3 && word.hasSuffix(tail)
        }
    }
}
