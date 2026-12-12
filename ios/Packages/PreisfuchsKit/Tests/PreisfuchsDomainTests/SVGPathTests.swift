import Foundation
import PreisfuchsDomain
import Testing

@Suite("SVG-Pfade für Wortmarke und Kategorie-Symbole")
struct SVGPathTests {
    @Test("Absolute und relative Linien, enge Schreibweise ohne Trennzeichen")
    func linesAndCompactNumbers() {
        #expect(SVGPathParser.segments("M12 7.5V5M12 5l1-1.5h3v-2z") == [
            .move(x: 12, y: 7.5), .line(x: 12, y: 5),
            .move(x: 12, y: 5), .line(x: 13, y: 3.5), .line(x: 16, y: 3.5), .line(x: 16, y: 1.5), .close,
        ])
        // „.5.5“ sind zwei Zahlen, weitere Paare nach M sind Linien.
        #expect(SVGPathParser.segments("m.5.5 1 1") == [.move(x: 0.5, y: 0.5), .line(x: 1.5, y: 1.5)])
    }

    @Test("Kubische Kurve absolut und als Kurzform S")
    func cubicAndSmooth() {
        #expect(SVGPathParser.segments("M0 0C1 2 3 4 5 6s2 0 4 1") == [
            .move(x: 0, y: 0),
            .cubic(c1x: 1, c1y: 2, c2x: 3, c2y: 4, x: 5, y: 6),
            // Erster Kontrollpunkt gespiegelt: 2·(5,6) − (3,4) = (7,8).
            .cubic(c1x: 7, c1y: 8, c2x: 7, c2y: 6, x: 9, y: 7),
        ])
    }

    @Test("Quadratische Kurve wird kubisch")
    func quadratic() {
        #expect(SVGPathParser.segments("M0 0Q3 3 6 0") == [
            .move(x: 0, y: 0), .cubic(c1x: 2, c1y: 2, c2x: 4, c2y: 2, x: 6, y: 0),
        ])
    }

    @Test("Halbkreis-Bogen: zwei Kurven über den Scheitel zum Ziel")
    func halfCircleArc() throws {
        let segments = SVGPathParser.segments("M0 0a1 1 0 0 1 2 0")
        #expect(segments.count == 3)
        guard case let .cubic(_, _, _, _, midX, midY) = segments[1],
              case let .cubic(_, _, _, _, endX, endY) = segments[2] else {
            Issue.record("Bogen besteht nicht aus Kurven: \(segments)")
            return
        }
        // sweep = 1 läuft im SVG-Raster (y nach unten) über den oberen Scheitel (1, −1).
        #expect(abs(midX - 1) < 1e-9)
        #expect(abs(midY + 1) < 1e-9)
        #expect(endX == 2)
        #expect(endY == 0)
    }

    @Test("Bogen-Schalter ohne Trennzeichen und Brot-Symbol der Android-App")
    func arcFlagsAndRealIcon() {
        #expect(SVGPathParser.segments("M0 0a1 1 0 012 0").count == 3)
        let bread = SVGPathParser.segments("M5 11a7 4.5 0 0 1 14 0v8H5z")
        #expect(bread.first == .move(x: 5, y: 11))
        #expect(bread.last == .close)
        #expect(bread.contains(.line(x: 19, y: 19)))
        #expect(bread.contains(.line(x: 5, y: 19)))
    }

    @Test("Unlesbarer Rest bricht ab, ohne abzustürzen")
    func brokenInput() {
        #expect(SVGPathParser.segments("") == [])
        #expect(SVGPathParser.segments("12 3") == [])
        #expect(SVGPathParser.segments("M1 1L2") == [.move(x: 1, y: 1)])
    }
}
