import SwiftUI

// Pfade erzeugt aus mobile/src/constants/brand-paths.ts und docs/brand/korblo-icon.svg (per Skript, nicht
// abgetippt). Schriftzug aus Fredoka Bold (SIL Open Font License 1.1), in Pfade umgewandelt; nur M L C Z, absolut.

/// Korblo-Wortmarke als einzelne Buchstaben und Ring im viewBox der Wortmarke (docs/brand/korblo-wordmark.svg),
/// dazu das „k“ des App-Symbols. Für die Start-Animation (`BrandIntro`) und die Einführung.
enum WordmarkPaths {
    /// Ein Buchstabe: linke Kante und Breite im viewBox, Umriss als SVG-Pfad.
    struct Letter: Identifiable, Equatable, Sendable {
        let id: String
        let x: CGFloat
        let width: CGFloat
        let d: String
    }

    static let viewBox = CGRect(x: -4, y: -77, width: 312, height: 83)

    /// k o r b l; das zweite „o“ ist der Ring.
    static let letters: [Letter] = [
        Letter(id: "k", x: 2, width: 49.12, d: """
            M46 -15.52C48.47 -13.32 49.79 -11.23 49.95 -9.27C50.12 -7.3 49 -5.05 46.61 -2.52\
            C44.8 -0.65 43.25 0.56 41.95 1.12C40.65 1.7 39.36 1.7 38.09 1.12\
            C36.83 0.56 35.34 -0.48 33.61 -2.02L21.3 -13.52L21.3 -8.02C21.3 -6.55 21.16 -5.11 20.89 -3.7\
            C20.62 -2.3 19.86 -1.17 18.61 -0.3C17.37 0.57 15.2 1 12.09 1C9.06 1 6.91 0.55 5.62 -0.34\
            C4.35 -1.25 3.6 -2.41 3.36 -3.81C3.12 -5.22 3 -6.66 3 -8.12L3 -63.89\
            C3 -65.42 3.13 -66.87 3.41 -68.23C3.68 -69.61 4.45 -70.74 5.72 -71.64C7 -72.55 9.16 -73 12.2 -73\
            C15.23 -73 17.37 -72.55 18.61 -71.64C19.86 -70.74 20.62 -69.59 20.89 -68.19\
            C21.16 -66.78 21.3 -65.31 21.3 -63.78L21.3 -36.16L29.73 -44.45\
            C31.32 -45.98 32.8 -47.03 34.19 -47.59C35.58 -48.16 36.96 -48.2 38.31 -47.7\
            C39.66 -47.2 41.1 -46.12 42.62 -44.45C45.21 -41.65 46.5 -39.38 46.5 -37.64\
            C46.5 -35.91 45.29 -33.84 42.86 -31.44L34.7 -24.33Z
            """),
        Letter(id: "o", x: 49, width: 55, d: """
            M76.59 2C73.53 2 70.43 1.38 67.3 0.14C64.16 -1.09 61.27 -2.85 58.64 -5.16\
            C56 -7.46 53.91 -10.23 52.34 -13.47C50.78 -16.72 50 -20.34 50 -24.34\
            C50 -28.02 50.7 -31.46 52.09 -34.66C53.49 -37.86 55.41 -40.69 57.84 -43.12\
            C60.28 -45.57 63.08 -47.49 66.25 -48.89C69.41 -50.3 72.8 -51 76.39 -51\
            C81.33 -51 85.8 -49.81 89.8 -47.44C93.8 -45.07 96.99 -41.88 99.39 -37.88\
            C101.8 -33.86 103 -29.39 103 -24.45C103 -20.24 102.2 -16.5 100.59 -13.22\
            C98.99 -9.95 96.88 -7.18 94.28 -4.91C91.69 -2.63 88.84 -0.91 85.73 0.25\
            C82.64 1.41 79.59 2 76.59 2Z M76.39 -16.3C77.4 -16.3 78.55 -16.55 79.86 -17.05\
            C81.16 -17.55 82.29 -18.41 83.25 -19.61C84.22 -20.82 84.7 -22.47 84.7 -24.56\
            C84.7 -26.24 84.35 -27.68 83.66 -28.88C82.96 -30.08 81.97 -31.02 80.7 -31.69\
            C79.44 -32.36 77.97 -32.7 76.3 -32.7C74.83 -32.7 73.49 -32.35 72.3 -31.64\
            C71.1 -30.94 70.13 -29.97 69.39 -28.73C68.66 -27.49 68.3 -26.06 68.3 -24.44\
            C68.3 -22.43 68.76 -20.82 69.69 -19.61C70.62 -18.41 71.72 -17.55 72.98 -17.05\
            C74.25 -16.55 75.39 -16.3 76.39 -16.3Z
            """),
        Letter(id: "r", x: 104, width: 41, d: """
            M114.05 1C111.02 1 108.88 0.55 107.61 -0.36C106.34 -1.27 105.58 -2.44 105.34 -3.88\
            C105.11 -5.31 105 -6.77 105 -8.23L105 -40.97C105 -42.5 105.13 -43.95 105.39 -45.31\
            C105.66 -46.69 106.43 -47.81 107.7 -48.69C108.97 -49.56 111.12 -50 114.14 -50\
            C117.09 -50 119.18 -49.57 120.42 -48.72C121.66 -47.86 122.41 -46.92 122.67 -45.89\
            C122.94 -44.87 123.08 -44.09 123.08 -43.55L121.48 -44.16\
            C121.48 -44.16 121.74 -44.45 122.27 -45.03C122.8 -45.61 123.57 -46.29 124.58 -47.06\
            C125.6 -47.84 126.82 -48.52 128.23 -49.11C129.66 -49.7 131.26 -50 133.03 -50\
            C133.62 -50 134.36 -49.94 135.25 -49.83C136.14 -49.72 137.1 -49.54 138.11 -49.27\
            C139.13 -48.99 140.08 -48.58 140.97 -48.03C141.86 -47.49 142.59 -46.77 143.16 -45.88\
            C143.72 -44.98 144 -43.88 144 -42.59C144 -39.16 143.29 -36.25 141.88 -33.84\
            C140.47 -31.45 138.61 -30.25 136.31 -30.25C135.06 -30.25 134.17 -30.33 133.64 -30.48\
            C133.12 -30.65 132.74 -30.81 132.52 -30.97C132.29 -31.13 132.02 -31.3 131.72 -31.45\
            C131.43 -31.62 130.88 -31.7 130.09 -31.7C129.1 -31.7 128.2 -31.59 127.38 -31.36\
            C126.55 -31.13 125.83 -30.79 125.2 -30.33C124.59 -29.88 124.11 -29.35 123.78 -28.73\
            C123.46 -28.12 123.3 -27.45 123.3 -26.73L123.3 -7.75C123.3 -6.33 123.16 -4.94 122.89 -3.58\
            C122.63 -2.21 121.86 -1.11 120.58 -0.27C119.3 0.58 117.12 1 114.05 1Z
            """),
        Letter(id: "b", x: 145, width: 53, d: """
            M174.05 1C170.82 1 168.01 0.27 165.62 -1.17C163.24 -2.62 161.28 -4.57 159.75 -7.03\
            C158.23 -9.49 157.1 -12.25 156.38 -15.31C155.66 -18.38 155.3 -21.55 155.3 -24.86\
            C155.3 -28.09 155.68 -31.22 156.45 -34.25C157.22 -37.28 158.37 -39.97 159.89 -42.33\
            C161.42 -44.68 163.35 -46.55 165.67 -47.92C168 -49.3 170.77 -50 173.95 -50\
            C176.88 -50 179.72 -49.29 182.48 -47.88C185.24 -46.46 187.72 -44.55 189.91 -42.17\
            C192.1 -39.79 193.83 -37.08 195.09 -34.05C196.36 -31.02 197 -27.88 197 -24.66\
            C197 -21.29 196.37 -18.05 195.11 -14.95C193.85 -11.86 192.14 -9.12 189.98 -6.73\
            C187.84 -4.35 185.39 -2.46 182.64 -1.08C179.89 0.3 177.02 1 174.05 1Z M171.69 -17.3\
            C172.97 -17.3 174.13 -17.63 175.19 -18.3C176.25 -18.96 177.1 -19.84 177.73 -20.94\
            C178.38 -22.04 178.7 -23.23 178.7 -24.5C178.7 -25.83 178.39 -27.05 177.78 -28.14\
            C177.18 -29.24 176.34 -30.11 175.28 -30.75C174.23 -31.38 173.06 -31.7 171.78 -31.7\
            C170.5 -31.7 169.33 -31.37 168.27 -30.7C167.21 -30.04 166.38 -29.16 165.77 -28.09\
            C165.16 -27.03 164.86 -25.83 164.86 -24.5C164.86 -23.23 165.18 -22.04 165.81 -20.94\
            C166.46 -19.84 167.29 -18.96 168.31 -18.3C169.34 -17.63 170.47 -17.3 171.69 -17.3Z M155.3 1\
            C152.2 1 150 0.55 148.69 -0.36C147.38 -1.27 146.61 -2.41 146.36 -3.81\
            C146.12 -5.22 146 -6.66 146 -8.14L146 -63.95C146 -65.49 146.13 -66.95 146.41 -68.33\
            C146.68 -69.7 147.46 -70.82 148.77 -71.69C150.07 -72.56 152.26 -73 155.34 -73\
            C158.43 -73 160.59 -72.55 161.83 -71.64C163.07 -70.73 163.79 -69.58 163.98 -68.17\
            C164.19 -66.77 164.3 -65.32 164.3 -63.84L164.3 -3.98C163.8 -2.25 162.89 -0.99 161.55 -0.19\
            C160.2 0.6 158.12 1 155.3 1Z
            """),
        Letter(id: "l", x: 199, width: 29, d: """
            M220.62 1C217.56 1 214.88 0.86 212.59 0.59C210.31 0.32 208.38 -0.21 206.78 -1\
            C205.19 -1.8 203.89 -2.95 202.89 -4.45C201.9 -5.96 201.17 -7.93 200.7 -10.36\
            C200.23 -12.8 200 -15.85 200 -19.53L200 -63.89C200 -65.42 200.13 -66.87 200.41 -68.23\
            C200.68 -69.61 201.45 -70.74 202.72 -71.64C204 -72.55 206.16 -73 209.2 -73\
            C212.23 -73 214.37 -72.55 215.61 -71.66C216.86 -70.76 217.62 -69.61 217.89 -68.22\
            C218.16 -66.83 218.3 -65.38 218.3 -63.86L218.3 -21.08C218.3 -20.09 218.3 -19.31 218.3 -18.75\
            C218.3 -18.19 218.38 -17.77 218.53 -17.5C218.7 -17.24 218.96 -17.09 219.31 -17.05\
            C219.68 -17.02 220.18 -17 220.83 -17C221.68 -17 222.58 -16.88 223.53 -16.64\
            C224.48 -16.41 225.29 -15.69 225.97 -14.48C226.66 -13.29 227 -11.21 227 -8.25\
            C227 -5.16 226.65 -2.97 225.95 -1.67C225.25 -0.37 224.41 0.4 223.41 0.64\
            C222.41 0.88 221.49 1 220.62 1Z
            """),
    ]

    static let ringCenter = CGPoint(x: 267.5, y: -35.5)
    static let ringRadius: CGFloat = 29.75
    static let ringStroke: CGFloat = 13.5

    // App-Symbol (docs/brand/korblo-icon.svg): Raster 100, Fläche mit Eckenradius, „k“ und Ring.
    static let markGrid: Double = 100
    static let markCornerRadius: CGFloat = 23
    static let markBackgroundHex: UInt32 = 0x2D1B3D
    static let markLetterHex: UInt32 = 0xFFF8EE
    static let markRingHex: UInt32 = 0xE0492F
    static let markRingCenter = CGPoint(x: 70, y: 58)
    static let markRingRadius: CGFloat = 11
    static let markRingStroke: CGFloat = 7
    static let markLetter = """
        M51.78 61.83C53.41 63.31 54.27 64.7 54.38 66.02C54.49 67.33 53.75 68.83 52.17 70.52\
        C50.98 71.77 49.96 72.58 49.09 72.95C48.24 73.33 47.39 73.33 46.56 72.95\
        C45.73 72.58 44.74 71.88 43.61 70.84L35.58 63.19L35.58 66.91C35.58 67.9 35.49 68.87 35.31 69.81\
        C35.14 70.76 34.64 71.53 33.81 72.11C32.99 72.7 31.55 73 29.5 73C27.5 73 26.07 72.69 25.22 72.08\
        C24.38 71.48 23.88 70.7 23.72 69.77C23.57 68.82 23.5 67.84 23.5 66.84L23.5 29.16\
        C23.5 28.12 23.59 27.14 23.77 26.22C23.94 25.29 24.45 24.53 25.3 23.92\
        C26.14 23.31 27.57 23 29.58 23C31.58 23 32.99 23.31 33.81 23.92\
        C34.64 24.53 35.14 25.3 35.31 26.25C35.49 27.19 35.58 28.18 35.58 29.23L35.58 47.91L41.08 42.38\
        C42.12 41.36 43.09 40.66 43.98 40.28C44.89 39.9 45.78 39.87 46.66 40.2\
        C47.54 40.54 48.48 41.26 49.48 42.38C51.16 44.24 52 45.76 52 46.92\
        C52 48.08 51.21 49.46 49.64 51.08L44.31 55.88ZM54.5 72
        """
}

extension WordmarkPaths {
    /// Maßstab vom viewBox der Wortmarke auf ein Rechteck (Seitenverhältnis bleibt).
    static func factor(in rect: CGRect) -> CGFloat {
        min(rect.width / viewBox.width, rect.height / viewBox.height)
    }

    /// Abbildung vom viewBox auf das Rechteck, oben links bündig.
    static func transform(in rect: CGRect) -> CGAffineTransform {
        let scale = WordmarkPaths.factor(in: rect)
        return CGAffineTransform(translationX: rect.minX - viewBox.minX * scale, y: rect.minY - viewBox.minY * scale)
            .scaledBy(x: scale, y: scale)
    }

    /// Mitte eines Buchstabens als Anker im Rechteck der Wortmarke (für `scaleEffect`).
    static func anchor(of letter: Letter) -> UnitPoint {
        UnitPoint(x: (letter.x + letter.width / 2 - viewBox.minX) / viewBox.width, y: 0.5)
    }

    /// Mitte des Rings als Anker im Rechteck der Wortmarke.
    static var ringAnchor: UnitPoint {
        UnitPoint(x: (ringCenter.x - viewBox.minX) / viewBox.width, y: (ringCenter.y - viewBox.minY) / viewBox.height)
    }

    /// Feste Farbe des App-Symbols: in Hell und Dunkel gleich, wie das Symbol auf dem Home-Bildschirm.
    static func markColor(_ hex: UInt32) -> Color {
        Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }

    /// Ein Buchstabe im Rechteck der ganzen Wortmarke. Aufruf: `LetterShape(letter: l).fill(AppColors.ink)`.
    struct LetterShape: Shape {
        let letter: Letter

        func path(in rect: CGRect) -> Path {
            Path(svg: letter.d).applying(WordmarkPaths.transform(in: rect))
        }
    }

    /// Ring der Wortmarke als Fläche (Strich eingerechnet). Aufruf: `RingShape().fill(AppColors.ring)`.
    struct RingShape: Shape {
        func path(in rect: CGRect) -> Path {
            let factor = WordmarkPaths.factor(in: rect)
            let center = WordmarkPaths.ringCenter.applying(WordmarkPaths.transform(in: rect))
            let radius = WordmarkPaths.ringRadius * factor
            return Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
                .strokedPath(StrokeStyle(lineWidth: WordmarkPaths.ringStroke * factor))
        }
    }
}
