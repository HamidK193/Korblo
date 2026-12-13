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

    @Test("Kassenbon: „1 Zeile“, „12 Zeilen“")
    func recognizedLines() {
        #expect(Wording.recognizedLines(1) == "1 Zeile erkannt")
        #expect(Wording.recognizedLines(12) == "12 Zeilen erkannt")
        #expect(Wording.recognizedLines(0) == "0 Zeilen erkannt")
    }
}
