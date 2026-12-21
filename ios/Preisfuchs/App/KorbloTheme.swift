import PreisfuchsDomain
import SwiftUI

/// Maße des Konzepts „Markt“, dieselben Werte wie in der Android-App (mobile/src/constants/theme.ts).
enum Metrics {
    /// Seitenrand der Screens.
    static let page: CGFloat = 20
    /// Mindestgröße einer Tippfläche (Apple HIG).
    static let touch: CGFloat = 44

    /// Eckenradien: Bildfläche 14, Zeilen 18, Hinweiskarten 20, Karten 22, Ranglisten-Karte 24,
    /// Korb-Karte 26, großes Produktbild 28. Pillen und runde Knöpfe nutzen `Capsule()`.
    enum Radius {
        static let small: CGFloat = 8
        static let medium: CGFloat = 14
        static let row: CGFloat = 18
        static let large: CGFloat = 20
        static let card: CGFloat = 22
        static let panel: CGFloat = 24
        static let xl: CGFloat = 26
        static let hero: CGFloat = 28
    }

    /// Abstände zwischen Elementen.
    enum Space {
        static let one: CGFloat = 4
        static let two: CGFloat = 8
        static let three: CGFloat = 12
        static let four: CGFloat = 16
        static let five: CGFloat = 24
        static let six: CGFloat = 32
    }

    /// Innenabstände nach Elementtyp.
    enum Inset {
        static let card: CGFloat = 16
        static let row: CGFloat = 14
        static let compact: CGFloat = 12
        static let banner: CGFloat = 20
        static let empty: CGFloat = 32
        static let chipH: CGFloat = 14
        static let chipV: CGFloat = 9
        static let pillH: CGFloat = 8
        static let pillV: CGFloat = 4
        static let buttonH: CGFloat = 24
        static let buttonV: CGFloat = 14
        static let segment: CGFloat = 4
    }
}

extension Font {
    /// Überschriften und Preise in Fredoka SemiBold (wie `DisplayText` in der Android-App).
    /// Wächst mit der Systemschrift; Ziffern gleich breit, damit Preise ruhig untereinander stehen.
    static func display(_ size: CGFloat, relativeTo style: Font.TextStyle = .title3) -> Font {
        .custom("Fredoka-SemiBold", size: size, relativeTo: style).monospacedDigit()
    }

    /// Fredoka Bold für die größten Zahlen und Titel.
    static func displayBold(_ size: CGFloat, relativeTo style: Font.TextStyle = .title3) -> Font {
        .custom("Fredoka-Bold", size: size, relativeTo: style).monospacedDigit()
    }
}

/// Fließtext in Systemschrift in der Größe des Entwurfs; wächst mit der Systemschrift.
private struct KorbloTextModifier: ViewModifier {
    @ScaledMetric private var size: CGFloat
    private let weight: Font.Weight

    init(size: CGFloat, weight: Font.Weight, relativeTo style: Font.TextStyle) {
        _size = ScaledMetric(wrappedValue: size, relativeTo: style)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.system(size: size, weight: weight))
    }
}

/// Textrollen der Hauptansichten. Hinweise und Zeilenmetadaten verwenden dieselbe Grundgröße.
enum KorbloTextRole {
    case pageTitle
    case sectionTitle
    case label
    case body
}

extension DynamicTypeSize {
    /// Beginnt am oberen Ende der in Korblo zugelassenen Schriftgrößen.
    var prefersStackedLayout: Bool { self >= .xxxLarge }
}

extension View {
    func korbloDisplay(_ size: CGFloat, bold: Bool = false, relativeTo style: Font.TextStyle = .title3) -> some View {
        modifier(KorbloDisplayModifier(size: size, bold: bold, style: style))
    }

    @ViewBuilder func korbloText(_ role: KorbloTextRole) -> some View {
        switch role {
        case .pageTitle:
            korbloDisplay(28, relativeTo: .largeTitle)
        case .sectionTitle:
            korbloDisplay(21, relativeTo: .title2)
        case .label:
            korbloText(15, .semibold, relativeTo: .subheadline)
        case .body:
            korbloText(15, relativeTo: .subheadline)
        }
    }

    /// Systemschrift in Entwurfsgröße (Android `AppText`): 400 `.regular`, 600 `.semibold`,
    /// 700 `.bold`, 800 `.heavy`. Für Überschriften und Preise stattdessen `.font(.display(21))`.
    func korbloText(_ size: CGFloat, _ weight: Font.Weight = .regular,
                    relativeTo style: Font.TextStyle = .body) -> some View {
        modifier(KorbloTextModifier(size: size, weight: weight, relativeTo: style))
    }
}

private struct KorbloDisplayModifier: ViewModifier {
    let size: CGFloat
    let bold: Bool
    let style: Font.TextStyle
    @Environment(\.appLanguage) private var language

    func body(content: Content) -> some View {
        if language == .tr {
            // Die gebündelten Fredoka-Dateien decken das türkische Alphabet nicht vollständig ab.
            content.korbloText(size, bold ? .bold : .semibold, relativeTo: style).fontDesign(.rounded)
        } else {
            content.font(bold ? .displayBold(size, relativeTo: style) : .display(size, relativeTo: style))
        }
    }
}

extension Path {
    /// Pfad aus dem `d`-Attribut eines SVG-Pfads (Leser in `SVGPathParser`, auf Linux getestet).
    init(svg d: String) {
        self.init()
        for segment in SVGPathParser.segments(d) {
            switch segment {
            case let .move(x, y):
                move(to: CGPoint(x: x, y: y))
            case let .line(x, y):
                addLine(to: CGPoint(x: x, y: y))
            case let .cubic(c1x, c1y, c2x, c2y, x, y):
                addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: c1x, y: c1y), control2: CGPoint(x: c2x, y: c2y))
            case .close:
                closeSubpath()
            }
        }
    }
}

/// Kreis eines Linien-Symbols im Raster des Symbols.
struct LineIconCircle: Equatable, Sendable {
    let x: Double
    let y: Double
    let radius: Double
}

/// Daten eines Linien-Symbols: SVG-Pfade und Kreise in einem quadratischen Raster.
struct LineIcon: Equatable, Sendable {
    let paths: [String]
    var circles: [LineIconCircle] = []
    var grid: Double = 24
}

/// Zeichnet ein `LineIcon`, auf das Zielrechteck skaliert. Aufruf z. B.
/// `LineIconShape(icon: icon).stroke(color, style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))`.
struct LineIconShape: Shape {
    let icon: LineIcon

    func path(in rect: CGRect) -> Path {
        var result = Path()
        for d in icon.paths { result.addPath(Path(svg: d)) }
        for circle in icon.circles {
            result.addEllipse(in: CGRect(x: circle.x - circle.radius, y: circle.y - circle.radius,
                                         width: circle.radius * 2, height: circle.radius * 2))
        }
        let scale = min(rect.width, rect.height) / CGFloat(icon.grid)
        return result.applying(CGAffineTransform(translationX: rect.minX, y: rect.minY).scaledBy(x: scale, y: scale))
    }
}
