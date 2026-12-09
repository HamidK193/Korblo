import Foundation

/// Kassenbon bei Netto: eine Kette, zwei Firmen (docs/KASSENBON.md, „Netto: welche Firma?“; docs/KETTEN.md).
/// In der Marktwahl gibt es einen Eintrag „Netto“; der Bon behält immer die genaue Firma (`netto_md` oder
/// `netto_dansk`), denn Preise zählen je Firma im Umkreis. Gleiche Regel wie `web/src/receipts.ts` und
/// `mobile/src/lib/receipts.ts`, gleiche Fälle: `data/fixtures/receipt-netto-cases.json`.
public enum ReceiptNetto {
    /// Eintrag „Netto“ in der Marktwahl (die Kette, keine `retailers.id`).
    public static let chainID = "netto"
    public static let marketDiscountID = "netto_md"
    public static let stavenhagenID = "netto_dansk"
    /// Firmen in der Reihenfolge der Frage „Welcher Netto?“.
    public static let memberIDs = [marketDiscountID, stavenhagenID]

    public static let question = "Welcher Netto?"
    public static let questionHint = "Netto Marken-Discount und Netto mit Hund (Stavenhagen) sind zwei Firmen mit eigenen Preisen. Bitte wähle, wo du eingekauft hast."
    public static let memberProblem = "Bitte wähle aus, welcher Netto es war."

    public static func isMember(_ retailerID: String?) -> Bool {
        guard let retailerID else { return false }
        return memberIDs.contains(retailerID)
    }

    /// Name einer Firma in der Frage „Welcher Netto?“.
    public static func memberTitle(_ retailerID: String) -> String {
        switch retailerID {
        case marketDiscountID: "Netto Marken-Discount"
        case stavenhagenID: "Netto mit Hund (Stavenhagen)"
        default: retailerID
        }
    }

    /// Hinweis auf eine Firma, als ganze Wörter in der Vergleichsschreibweise (`Chains.normalize`).
    /// `strong`: zeigt auch, dass es ein Netto-Bon ist; sonst zählt der Hinweis nur, wenn Netto gewählt ist.
    private struct Clue: Sendable {
        let member: String
        let words: String
        let strong: Bool
    }

    private static let clues: [Clue] = [
        Clue(member: marketDiscountID, words: "netto marken", strong: true),
        Clue(member: marketDiscountID, words: "netto md", strong: true),
        Clue(member: marketDiscountID, words: "marken discount", strong: true),
        Clue(member: marketDiscountID, words: "maxhuette", strong: false),
        Clue(member: marketDiscountID, words: "maxhutte", strong: false),
        Clue(member: marketDiscountID, words: "netto online", strong: false),
        Clue(member: stavenhagenID, words: "netto aps", strong: true),
        Clue(member: stavenhagenID, words: "netto stavenhagen", strong: true),
        Clue(member: stavenhagenID, words: "aps co kg", strong: false),
        Clue(member: stavenhagenID, words: "netto de", strong: false),
        Clue(member: stavenhagenID, words: "salling group", strong: false),
    ]

    /// Zeilen-Anfänge, die nur „Netto“ zeigen (Logo), auch „Netto Filiale …“; keine Steuerzeile.
    private static let nettoLineStarts = ["netto filiale", "netto markt", "netto supermarkt"]

    public struct Detection: Equatable, Sendable {
        /// Der Bon zeigt Netto (Zeile nur „Netto“ oder ein starker Hinweis).
        public let isNetto: Bool
        /// Gefundene Firmen in der Reihenfolge von `memberIDs`.
        public let members: [String]

        public init(isNetto: Bool, members: [String]) {
            self.isNetto = isNetto
            self.members = members
        }
    }

    /// Netto-Bon und Firmen-Hinweise in den erkannten Zeilen (ohne Server).
    public static func detect(lines: [String]) -> Detection {
        var isNetto = false
        var found = Set<String>()
        for line in lines {
            let text = Chains.normalize(line)
            guard !text.isEmpty else { continue }
            if text == "netto" || nettoLineStarts.contains(where: { text == $0 || text.hasPrefix($0 + " ") }) {
                isNetto = true
            }
            let padded = " \(text) "
            for clue in clues where padded.contains(" \(clue.words) ") {
                found.insert(clue.member)
                if clue.strong { isNetto = true }
            }
        }
        return Detection(isNetto: isNetto, members: memberIDs.filter { found.contains($0) })
    }

    /// Firma eines Netto-Bons aus den Hinweisen und der Erkennung des Servers (`retailer_hint`):
    /// genau eine → diese; keine oder beide → nil (nicht raten, fragen).
    public static func member(lines: [String], serverHint: String?) -> String? {
        var found = Set(detect(lines: lines).members)
        if let serverHint, isMember(serverHint) { found.insert(serverHint) }
        return found.count == 1 ? found.first : nil
    }

    /// Marktwahl: Eintrag (`retailers.id` oder `netto`) und bei Netto die Firma.
    public struct Choice: Equatable, Sendable {
        public let chain: String?
        public let member: String?

        public init(chain: String?, member: String?) {
            self.chain = chain
            self.member = member
        }
    }

    /// Auswahl nach der ersten Vorschau: Netto, wenn der Server eine Netto-Firma erkennt oder gar keine Kette
    /// und der Bon Netto zeigt; dann die Firma, wenn sie eindeutig ist. Sonst die Kette des Servers.
    public static func initialChoice(retailerID: String?, retailerHint: String?, lines: [String]) -> Choice {
        let recognized = isMember(retailerHint)
            || (retailerID == nil && retailerHint == nil && detect(lines: lines).isNetto)
        if recognized { return Choice(chain: chainID, member: member(lines: lines, serverHint: retailerHint)) }
        return Choice(chain: retailerID, member: nil)
    }

    /// `retailer_id` für den Bon. Bei Netto entscheidet eine gewählte Filiale (ihr Händler), sonst die Antwort auf
    /// „Welcher Netto?“; ohne Firma bleibt es `netto` und das Senden ist gesperrt (`memberProblem`).
    public static func retailerID(choice: String?, member: String?, storeRetailerID: String? = nil) -> String? {
        guard choice == chainID else { return choice }
        if let storeRetailerID, isMember(storeRetailerID) { return storeRetailerID }
        return member ?? chainID
    }

    /// Händler für die Filialsuche: die gewählte Kette; bei Netto die gewählte Firma, ohne Firma beide
    /// (die gewählte Filiale bestimmt dann die Firma).
    public static func storeRetailerIDs(choice: String?, member: String?) -> [String] {
        guard let choice else { return [] }
        guard choice == chainID else { return [choice] }
        if let member, isMember(member) { return [member] }
        return memberIDs
    }
}
