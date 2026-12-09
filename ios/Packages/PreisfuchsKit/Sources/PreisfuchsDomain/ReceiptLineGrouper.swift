import Foundation

/// Ein erkannter Textblock (Wort oder Wortgruppe) vom Kassenbon-Foto.
/// Koordinaten mit Ursprung oben links, in beliebiger Einheit (z. B. 0…1 relativ zum Bild).
public struct ReceiptOCRWord: Equatable, Sendable {
    public let text: String
    public let x: Double
    public let y: Double
    public let width: Double
    public let height: Double

    public init(text: String, x: Double, y: Double, width: Double, height: Double) {
        self.text = text
        self.x = x
        self.y = y
        self.width = width
        self.height = height
    }
}

/// Fügt erkannte Textblöcke zu Bonzeilen zusammen („NAME … PREIS A“), damit der Server Name und Preis
/// in derselben Zeile findet (docs/KASSENBON.md). Gleiche Regeln wie Web und Android.
public enum ReceiptLineGrouper {
    public static let maxLines = 200
    public static let maxLineLength = 200

    private struct Line {
        var words: [ReceiptOCRWord]
        var topSum: Double
        var bottomSum: Double

        var top: Double { topSum / Double(words.count) }
        var bottom: Double { bottomSum / Double(words.count) }
        var height: Double { max(0, bottom - top) }
        var center: Double { (top + bottom) / 2 }
    }

    /// Ordnet Wörter nach vertikaler Überlappung zu Zeilen, je Zeile links nach rechts, Zeilen von oben nach unten.
    public static func group(_ words: [ReceiptOCRWord]) -> [String] {
        let cleaned = words.compactMap { word -> ReceiptOCRWord? in
            let text = word.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty, word.height.isFinite, word.y.isFinite, word.x.isFinite else { return nil }
            return ReceiptOCRWord(text: text, x: word.x, y: word.y, width: word.width, height: max(0, word.height))
        }
        let sorted = cleaned.sorted { left, right in
            let leftCenter = left.y + left.height / 2
            let rightCenter = right.y + right.height / 2
            return leftCenter == rightCenter ? left.x < right.x : leftCenter < rightCenter
        }

        var lines: [Line] = []
        for word in sorted {
            let top = word.y
            let bottom = word.y + word.height
            var bestIndex: Int?
            var bestOverlap = 0.0
            for (index, line) in lines.enumerated() {
                let overlap = min(bottom, line.bottom) - max(top, line.top)
                let needed = 0.5 * min(word.height, line.height)
                if overlap > 0, overlap >= needed, overlap > bestOverlap {
                    bestOverlap = overlap
                    bestIndex = index
                }
            }
            if let bestIndex {
                lines[bestIndex].words.append(word)
                lines[bestIndex].topSum += top
                lines[bestIndex].bottomSum += bottom
            } else {
                lines.append(Line(words: [word], topSum: top, bottomSum: bottom))
            }
        }

        return lines
            .sorted { $0.center < $1.center }
            .prefix(maxLines)
            .map { line in
                let text = line.words.sorted { $0.x < $1.x }.map(\.text).joined(separator: " ")
                // Postgres zählt Unicode-Skalare (char_length), nicht Grapheme.
                return String(String.UnicodeScalarView(text.unicodeScalars.prefix(maxLineLength)))
            }
    }
}
