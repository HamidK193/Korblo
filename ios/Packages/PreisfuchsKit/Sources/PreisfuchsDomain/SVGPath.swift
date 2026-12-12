import Foundation

/// Ein Stück eines SVG-Pfads in absoluten Koordinaten. Quadratische Kurven und Bögen (`Q`, `A`)
/// kommen als kubische Kurven heraus, damit die App nur vier Fälle zeichnen muss.
public enum SVGPathSegment: Equatable, Sendable {
    case move(x: Double, y: Double)
    case line(x: Double, y: Double)
    case cubic(c1x: Double, c1y: Double, c2x: Double, c2y: Double, x: Double, y: Double)
    case close
}

/// Liest das `d`-Attribut eines SVG-Pfads (Wortmarke, Kategorie-Symbole aus der Android-App).
/// Unterstützt `M L H V C S Q T A Z`, absolut und relativ. Unlesbare Reste werden ignoriert.
public enum SVGPathParser {
    public static func segments(_ d: String) -> [SVGPathSegment] {
        var scanner = ByteScanner(bytes: Array(d.utf8))
        var result: [SVGPathSegment] = []
        var current = Point(x: 0, y: 0)
        var start = Point(x: 0, y: 0)
        // Letzter Kontrollpunkt für die Kurzformen S und T.
        var lastCubicControl: Point?
        var lastQuadControl: Point?
        var command: UInt8 = 0

        while true {
            scanner.skipSeparators()
            guard let byte = scanner.peek() else { break }
            if ByteScanner.isCommand(byte) {
                command = byte
                scanner.advance()
            } else if command == 0 {
                break
            }
            let relative = command >= 97
            let base = relative ? current : Point(x: 0, y: 0)

            switch command {
            case 77, 109: // M m
                guard let x = scanner.number(), let y = scanner.number() else { return result }
                current = Point(x: base.x + x, y: base.y + y)
                start = current
                result.append(.move(x: current.x, y: current.y))
                // Weitere Zahlenpaare nach M gelten als Linien.
                command = relative ? 108 : 76
                lastCubicControl = nil
                lastQuadControl = nil
            case 76, 108: // L l
                guard let x = scanner.number(), let y = scanner.number() else { return result }
                current = Point(x: base.x + x, y: base.y + y)
                result.append(.line(x: current.x, y: current.y))
                lastCubicControl = nil
                lastQuadControl = nil
            case 72, 104: // H h
                guard let x = scanner.number() else { return result }
                current = Point(x: base.x + x, y: current.y)
                result.append(.line(x: current.x, y: current.y))
                lastCubicControl = nil
                lastQuadControl = nil
            case 86, 118: // V v
                guard let y = scanner.number() else { return result }
                current = Point(x: current.x, y: base.y + y)
                result.append(.line(x: current.x, y: current.y))
                lastCubicControl = nil
                lastQuadControl = nil
            case 67, 99: // C c
                guard let x1 = scanner.number(), let y1 = scanner.number(),
                      let x2 = scanner.number(), let y2 = scanner.number(),
                      let x = scanner.number(), let y = scanner.number() else { return result }
                let control2 = Point(x: base.x + x2, y: base.y + y2)
                let end = Point(x: base.x + x, y: base.y + y)
                result.append(.cubic(c1x: base.x + x1, c1y: base.y + y1, c2x: control2.x, c2y: control2.y, x: end.x, y: end.y))
                current = end
                lastCubicControl = control2
                lastQuadControl = nil
            case 83, 115: // S s
                guard let x2 = scanner.number(), let y2 = scanner.number(),
                      let x = scanner.number(), let y = scanner.number() else { return result }
                let control1 = lastCubicControl.map { Point(x: 2 * current.x - $0.x, y: 2 * current.y - $0.y) } ?? current
                let control2 = Point(x: base.x + x2, y: base.y + y2)
                let end = Point(x: base.x + x, y: base.y + y)
                result.append(.cubic(c1x: control1.x, c1y: control1.y, c2x: control2.x, c2y: control2.y, x: end.x, y: end.y))
                current = end
                lastCubicControl = control2
                lastQuadControl = nil
            case 81, 113: // Q q
                guard let x1 = scanner.number(), let y1 = scanner.number(),
                      let x = scanner.number(), let y = scanner.number() else { return result }
                let control = Point(x: base.x + x1, y: base.y + y1)
                let end = Point(x: base.x + x, y: base.y + y)
                result.append(quadratic(from: current, control: control, to: end))
                current = end
                lastQuadControl = control
                lastCubicControl = nil
            case 84, 116: // T t
                guard let x = scanner.number(), let y = scanner.number() else { return result }
                let control = lastQuadControl.map { Point(x: 2 * current.x - $0.x, y: 2 * current.y - $0.y) } ?? current
                let end = Point(x: base.x + x, y: base.y + y)
                result.append(quadratic(from: current, control: control, to: end))
                current = end
                lastQuadControl = control
                lastCubicControl = nil
            case 65, 97: // A a
                guard let rx = scanner.number(), let ry = scanner.number(), let rotation = scanner.number(),
                      let largeArc = scanner.flag(), let sweep = scanner.flag(),
                      let x = scanner.number(), let y = scanner.number() else { return result }
                let end = Point(x: base.x + x, y: base.y + y)
                result.append(contentsOf: arc(from: current, rx: rx, ry: ry, rotation: rotation,
                                              largeArc: largeArc, sweep: sweep, to: end))
                current = end
                lastCubicControl = nil
                lastQuadControl = nil
            case 90, 122: // Z z
                result.append(.close)
                current = start
                lastCubicControl = nil
                lastQuadControl = nil
                // Nach Z muss ein neuer Befehl folgen; Zahlen ohne Befehl beenden den Pfad.
                command = 0
            default:
                return result
            }
        }
        return result
    }

    private struct Point: Equatable {
        var x: Double
        var y: Double
    }

    private static func quadratic(from start: Point, control: Point, to end: Point) -> SVGPathSegment {
        .cubic(
            c1x: start.x + 2.0 / 3.0 * (control.x - start.x), c1y: start.y + 2.0 / 3.0 * (control.y - start.y),
            c2x: end.x + 2.0 / 3.0 * (control.x - end.x), c2y: end.y + 2.0 / 3.0 * (control.y - end.y),
            x: end.x, y: end.y
        )
    }

    /// Elliptischer Bogen nach der SVG-Spezifikation (Anhang „Elliptical arc implementation notes“),
    /// zerlegt in Kurven von höchstens 90°.
    private static func arc(from start: Point, rx radiusX: Double, ry radiusY: Double, rotation: Double,
                            largeArc: Bool, sweep: Bool, to end: Point) -> [SVGPathSegment] {
        if start == end { return [] }
        var rx = abs(radiusX)
        var ry = abs(radiusY)
        if rx == 0 || ry == 0 { return [.line(x: end.x, y: end.y)] }

        let phi = rotation * Double.pi / 180
        let cosPhi = cos(phi)
        let sinPhi = sin(phi)
        let dx = (start.x - end.x) / 2
        let dy = (start.y - end.y) / 2
        let x1 = cosPhi * dx + sinPhi * dy
        let y1 = -sinPhi * dx + cosPhi * dy

        // Zu kleine Radien so weit vergrößern, dass der Bogen beide Punkte erreicht.
        let lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
        if lambda > 1 {
            let scale = lambda.squareRoot()
            rx *= scale
            ry *= scale
        }

        let numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
        let denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1
        var factor = denominator == 0 ? 0 : max(0, numerator / denominator).squareRoot()
        if largeArc == sweep { factor = -factor }
        let centerX1 = factor * (rx * y1 / ry)
        let centerY1 = factor * -(ry * x1 / rx)
        let centerX = cosPhi * centerX1 - sinPhi * centerY1 + (start.x + end.x) / 2
        let centerY = sinPhi * centerX1 + cosPhi * centerY1 + (start.y + end.y) / 2

        func angle(_ ux: Double, _ uy: Double, _ vx: Double, _ vy: Double) -> Double {
            let length = (ux * ux + uy * uy).squareRoot() * (vx * vx + vy * vy).squareRoot()
            guard length > 0 else { return 0 }
            let value = acos(max(-1, min(1, (ux * vx + uy * vy) / length)))
            return ux * vy - uy * vx < 0 ? -value : value
        }

        let startX = (x1 - centerX1) / rx
        let startY = (y1 - centerY1) / ry
        let theta = angle(1, 0, startX, startY)
        var delta = angle(startX, startY, (-x1 - centerX1) / rx, (-y1 - centerY1) / ry)
        if !sweep && delta > 0 { delta -= 2 * Double.pi }
        if sweep && delta < 0 { delta += 2 * Double.pi }

        let count = max(1, Int((abs(delta) / (Double.pi / 2) - 1e-9).rounded(.up)))
        let step = delta / Double(count)
        let handle = 4.0 / 3.0 * tan(step / 4)

        func point(_ ux: Double, _ uy: Double) -> Point {
            Point(x: cosPhi * rx * ux - sinPhi * ry * uy + centerX, y: sinPhi * rx * ux + cosPhi * ry * uy + centerY)
        }

        var segments: [SVGPathSegment] = []
        var from = theta
        for index in 0..<count {
            let to = from + step
            let control1 = point(cos(from) - handle * sin(from), sin(from) + handle * cos(from))
            let control2 = point(cos(to) + handle * sin(to), sin(to) - handle * cos(to))
            // Der letzte Punkt ist genau das Ziel, ohne Rundungsfehler.
            let target = index == count - 1 ? end : point(cos(to), sin(to))
            segments.append(.cubic(c1x: control1.x, c1y: control1.y, c2x: control2.x, c2y: control2.y, x: target.x, y: target.y))
            from = to
        }
        return segments
    }

    private struct ByteScanner {
        let bytes: [UInt8]
        var index = 0

        init(bytes: [UInt8]) {
            self.bytes = bytes
        }

        static func isCommand(_ byte: UInt8) -> Bool {
            // Buchstaben außer e/E (Exponent in Zahlen).
            let isLetter = (65...90).contains(byte) || (97...122).contains(byte)
            return isLetter && byte != 69 && byte != 101
        }

        func peek() -> UInt8? {
            index < bytes.count ? bytes[index] : nil
        }

        mutating func advance() {
            index += 1
        }

        mutating func skipSeparators() {
            while let byte = peek(), byte == 32 || byte == 44 || byte == 9 || byte == 10 || byte == 13 {
                index += 1
            }
        }

        /// Bogen-Schalter: genau eine Ziffer 0 oder 1, auch ohne Trennzeichen zur nächsten Zahl.
        mutating func flag() -> Bool? {
            skipSeparators()
            guard let byte = peek(), byte == 48 || byte == 49 else { return nil }
            index += 1
            return byte == 49
        }

        mutating func number() -> Double? {
            skipSeparators()
            let begin = index
            if let byte = peek(), byte == 43 || byte == 45 { index += 1 }
            var digits = 0
            while let byte = peek(), (48...57).contains(byte) {
                index += 1
                digits += 1
            }
            if let byte = peek(), byte == 46 {
                index += 1
                while let byte = peek(), (48...57).contains(byte) {
                    index += 1
                    digits += 1
                }
            }
            guard digits > 0 else {
                index = begin
                return nil
            }
            if let byte = peek(), byte == 69 || byte == 101 {
                let mark = index
                index += 1
                if let sign = peek(), sign == 43 || sign == 45 { index += 1 }
                var exponentDigits = 0
                while let digit = peek(), (48...57).contains(digit) {
                    index += 1
                    exponentDigits += 1
                }
                if exponentDigits == 0 { index = mark }
            }
            return Double(String(decoding: bytes[begin..<index], as: UTF8.self))
        }
    }
}
