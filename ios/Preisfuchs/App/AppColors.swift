import SwiftUI
import UIKit

/// Ein Farbwert für hell und dunkel als Hex (0xRRGGBB).
struct ColorPair: Equatable, Sendable {
    let light: UInt32
    let dark: UInt32
}

/// Korblo-Palette (docs/BRANDING.md, Betreiberentscheidung 09.12.2026): dieselben Werte wie Website
/// und Android-App. Text auf Seite, Karte und Butter erreicht in beiden Modi mindestens 4,5:1
/// (geprüft in `PaletteContrastTests`).
enum Palette {
    static let ink = ColorPair(light: 0x2D1B3D, dark: 0xFFF3E6)
    static let paper = ColorPair(light: 0xFAF7F2, dark: 0x1A1323)
    static let chrome = ColorPair(light: 0xFFF1DE, dark: 0x241A30)
    static let card = ColorPair(light: 0xFFFFFF, dark: 0x2C2139)
    static let soft = ColorPair(light: 0xFFF0CC, dark: 0x3A3020)
    static let border = ColorPair(light: 0xECE4D8, dark: 0x3F3250)
    static let accent = ColorPair(light: 0xB32E18, dark: 0xFF8F73)
    static let action = ColorPair(light: 0xC2341D, dark: 0xC2341D)
    static let savings = ColorPair(light: 0x1F6B4A, dark: 0xA6E8C8)
    static let inkSecondary = ColorPair(light: 0x5E4D6B, dark: 0xC9B8D6)
    static let warning = ColorPair(light: 0x8A4B00, dark: 0xFFB86B)
}

/// Farben der App: Aubergine, Creme, Butter, Tomate, Minze. Keine kühlen System-Grautöne,
/// kein reines Schwarz als Hintergrund.
enum AppColors {
    /// Text.
    static let ink = adaptive(Palette.ink)
    /// Seitenhintergrund jedes Screens und Sheets.
    static let paper = adaptive(Palette.paper)
    /// Navigations- und Tab-Leiste, Kopfstreifen.
    static let chrome = adaptive(Palette.chrome)
    /// Karten, Listenzeilen und Chips auf der Seite.
    static let card = adaptive(Palette.card)
    /// Helles Butter für hervorgehobene Flächen (Antwortkarte, Suchfeld, günstigster Preis).
    static let soft = adaptive(Palette.soft)
    static let border = adaptive(Palette.border)
    /// Tomate als Text-, Link- und Fehlerfarbe; dunkel aufgehellt für Kontrast.
    static let accent = adaptive(Palette.accent)
    /// Fläche für Hauptaktionen mit weißer Schrift (5,5:1 in beiden Modi).
    static let action = adaptive(Palette.action)
    /// Ersparnis und Erfolg.
    static let savings = adaptive(Palette.savings)
    /// Warmer Nebentext statt System-Grau.
    static let inkSecondary = adaptive(Palette.inkSecondary)
    /// Warnfarbe, z. B. für alte Preise.
    static let warning = adaptive(Palette.warning)

    private static func adaptive(_ pair: ColorPair) -> Color {
        let light = pair.light
        let dark = pair.dark
        return Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1
            )
        })
    }
}

extension View {
    /// Seite in der Seitenfarbe (auch für Listen und Formulare) und Navigationsleiste in Creme
    /// bzw. Aubergine. Gehört an den Inhalt im `NavigationStack` jedes Screens und Sheets.
    func korbloScreen() -> some View {
        scrollContentBackground(.hidden)
            .background(AppColors.paper)
            .toolbarBackground(AppColors.chrome, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
    }

    /// Tab-Leiste in Creme bzw. Aubergine; gehört an den Inhalt jedes Tabs.
    func korbloTabBar() -> some View {
        toolbarBackground(AppColors.chrome, for: .tabBar)
            .toolbarBackground(.visible, for: .tabBar)
    }
}

/// Listen-Abschnitt mit Überschrift in warmem Nebentext statt System-Grau (Kontrast ab 6,8:1).
struct KorbloSection<Content: View>: View {
    private let title: String
    private let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        Section {
            content
        } header: {
            Text(title).foregroundStyle(AppColors.inkSecondary)
        }
    }
}
