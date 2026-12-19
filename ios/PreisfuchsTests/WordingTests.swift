import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Zähler in Einzahl und Mehrzahl")
struct WordingTests {
    @Test("Korb leeren: bei einem Artikel ohne „Alle“")
    func removeAllArticles() {
        #expect(Wording.removeAllArticles(1) == "Artikel entfernen")
        #expect(Wording.removeAllArticles(4) == "Alle 4 Artikel entfernen")
    }

    @Test("Artikel ohne Preis: „ist“ bei einem, „sind“ bei mehreren")
    func unpricedNote() {
        #expect(Wording.unpricedNote(1) == "1 Artikel ohne bekannten Preis ist nicht eingerechnet.")
        #expect(Wording.unpricedNote(3) == "3 Artikel ohne bekannten Preis sind nicht eingerechnet.")
    }

    @Test("Eckknopf der Karte: Name mit Packung, im Korb mit Menge")
    @MainActor
    func cornerButtonLabels() {
        let milk = GroceryProduct(id: "milk", name: "Milch", category: "Molkerei", packageSize: "1 l",
                                  symbolName: "basket", prices: [])
        let loose = GroceryProduct(id: "loose", name: "Bananen", category: "Obst", packageSize: " ",
                                   symbolName: "basket", prices: [])
        #expect(ProductCornerButton.accessibilityLabel(for: milk, quantity: nil) == "Milch 1 l in den Korb legen")
        #expect(ProductCornerButton.accessibilityLabel(for: milk, quantity: 2) == "Milch 1 l, 2 im Korb, Menge ändern")
        #expect(ProductCornerButton.accessibilityLabel(for: loose, quantity: 1) == "Bananen, 1 im Korb, Menge ändern")
        #expect(Wording.inBasketCount(3) == "3 im Korb")
    }

    @Test("Kassenbon: „1 Zeile“, „12 Zeilen“")
    func recognizedLines() {
        #expect(Wording.recognizedLines(1) == "1 Zeile erkannt")
        #expect(Wording.recognizedLines(12) == "12 Zeilen erkannt")
        #expect(Wording.recognizedLines(0) == "0 Zeilen erkannt")
    }
}
