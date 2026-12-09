import Foundation
import PreisfuchsDomain
import Testing

/// Gleiche Fälle wie die Zeilen-Tests in Web und Android.
@Suite("Kassenbon: Textblöcke zu Zeilen")
struct ReceiptLineGrouperTests {
    private func word(_ text: String, x: Double, y: Double, width: Double = 0.2, height: Double = 0.02) -> ReceiptOCRWord {
        ReceiptOCRWord(text: text, x: x, y: y, width: width, height: height)
    }

    @Test("Zweispaltiger Bon: Name und Preis landen in derselben Zeile")
    func twoColumns() {
        // Vision liefert oft erst die linke Spalte, dann die rechte.
        let words = [
            word("MILCH 3,5%", x: 0.05, y: 0.10),
            word("Butter", x: 0.05, y: 0.13),
            word("Bananen", x: 0.05, y: 0.16),
            word("1,19 A", x: 0.70, y: 0.10),
            word("1,79 A", x: 0.70, y: 0.13),
            word("1,13 A", x: 0.70, y: 0.16),
        ]
        #expect(ReceiptLineGrouper.group(words) == ["MILCH 3,5% 1,19 A", "Butter 1,79 A", "Bananen 1,13 A"])
    }

    @Test("Leicht schräges Foto: der Preis liegt etwas tiefer, gehört aber zur Zeile")
    func slightTilt() {
        let words = [
            word("Gurke", x: 0.05, y: 0.200),
            word("0,69 A", x: 0.70, y: 0.208),
            word("Joghurt", x: 0.05, y: 0.230),
            word("0,49 A", x: 0.70, y: 0.238),
        ]
        #expect(ReceiptLineGrouper.group(words) == ["Gurke 0,69 A", "Joghurt 0,49 A"])
    }

    @Test("Leere und reine Leerzeichen-Blöcke fallen weg")
    func empty() {
        #expect(ReceiptLineGrouper.group([]) == [])
        #expect(ReceiptLineGrouper.group([word("  ", x: 0, y: 0), word("\n", x: 0.5, y: 0)]) == [])
        #expect(ReceiptLineGrouper.group([word("  Kaffee ", x: 0, y: 0)]) == ["Kaffee"])
    }

    @Test("Zeilen von oben nach unten, Wörter von links nach rechts")
    func ordering() {
        let words = [
            word("A", x: 0.70, y: 0.30, width: 0.05),
            word("SUMME", x: 0.05, y: 0.50),
            word("Cola", x: 0.05, y: 0.30),
            word("1,39", x: 0.50, y: 0.30),
            word("LIDL", x: 0.40, y: 0.02),
            word("4,86", x: 0.70, y: 0.50),
        ]
        #expect(ReceiptLineGrouper.group(words) == ["LIDL", "Cola 1,39 A", "SUMME 4,86"])
    }

    @Test("Höchstens 200 Zeilen mit je höchstens 200 Zeichen")
    func truncation() {
        let long = String(repeating: "x", count: 250)
        #expect(ReceiptLineGrouper.group([word(long, x: 0, y: 0)]).first?.count == 200)
        let many = (0..<250).map { index in word("Zeile \(index)", x: 0, y: Double(index) * 0.03) }
        let lines = ReceiptLineGrouper.group(many)
        #expect(lines.count == 200)
        #expect(lines.first == "Zeile 0")
        #expect(lines.last == "Zeile 199")
    }
}
