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
    /// Angebotspreis auf Produktkarten: Aktion-Rot; dunkel das aufgehellte Tomate, weil `#C2341D` als Schrift auf
    /// dunklen Karten nur 2,7:1 erreicht.
    static let offerPrice = ColorPair(light: 0xC2341D, dark: 0xFF8F73)
    static let savings = ColorPair(light: 0x1F6B4A, dark: 0xA6E8C8)
    static let inkSecondary = ColorPair(light: 0x5E4D6B, dark: 0xC9B8D6)
    static let warning = ColorPair(light: 0x8A4B00, dark: 0xFFB86B)

    // Weitere Flächen und Linien wie in der Android-App (mobile/src/constants/theme.ts).
    static let butter = ColorPair(light: 0xFFE7A3, dark: 0x4A3C1D)
    static let tile = ColorPair(light: 0xFFF4DC, dark: 0x362A44)
    static let chromeLine = ColorPair(light: 0xEEDFCB, dark: 0x3F3250)
    static let divider = ColorPair(light: 0xF3E6D4, dark: 0x382C47)
    static let fieldShadow = ColorPair(light: 0xF0DFC4, dark: 0x140E1B)
    static let ring = ColorPair(light: 0xD23A22, dark: 0xE0492F)
    static let savingsSoft = ColorPair(light: 0xE3F6EC, dark: 0x1D3A2E)
    static let savingsFill = ColorPair(light: 0x1F6B4A, dark: 0x2E8A60)
    static let danger = ColorPair(light: 0xC2362B, dark: 0xFF8A7A)
    static let dangerSoft = ColorPair(light: 0xFBE4E1, dark: 0x4A231D)
    static let warningSoft = ColorPair(light: 0xFFF6E5, dark: 0x43301C)
    static let warningBorder = ColorPair(light: 0xF3D9A6, dark: 0x6B5228)
    static let checkRing = ColorPair(light: 0xC9B8A2, dark: 0x6E5D7C)
    static let unread = ColorPair(light: 0xFFF7F7, dark: 0x3A2230)
    static let chevron = ColorPair(light: 0xB5B1AB, dark: 0x7D6F88)
    static let inverse = ColorPair(light: 0x2D1B3D, dark: 0xFFF3E6)
    static let onInverse = ColorPair(light: 0xFFFFFF, dark: 0x2D1B3D)

    // Pastellflächen der Kategorie-Kreise und Einführungskarten (mobile/src/components/category-icon.tsx).
    static let pastelMint = ColorPair(light: 0xE3F6EC, dark: 0x1F3A2F)
    static let pastelButter = ColorPair(light: 0xFFF0CC, dark: 0x3D3220)
    static let pastelPeach = ColorPair(light: 0xF6D2C4, dark: 0x45291F)
    static let pastelLavender = ColorPair(light: 0xE3DAF0, dark: 0x352A4A)
    static let pastelWhite = ColorPair(light: 0xFFFFFF, dark: 0x2C2139)

    // Symbolfarben der Einstellungszeilen (Symbol in der Farbe auf 10 % derselben Farbe).
    static let tintOrange = ColorPair(light: 0xE8692B, dark: 0xFFB07A)
    static let tintRed = ColorPair(light: 0xD9443B, dark: 0xFF8A7A)
    static let tintGreen = ColorPair(light: 0x1F7A4D, dark: 0xA6E8C8)
    static let tintBlue = ColorPair(light: 0x3B6FD8, dark: 0x9DB8F5)
    static let tintViolet = ColorPair(light: 0x6B5BD2, dark: 0xC3B8FF)
    static let tintTeal = ColorPair(light: 0x0E8AA8, dark: 0x8FD8EA)
    static let tintGray = ColorPair(light: 0x6E6A64, dark: 0xC9B8D6)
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
    /// Helles Butter für kleine hervorgehobene Flächen (gewählter Zustand, Schiene der Umschalter).
    /// Karten, Suchfelder und Chips liegen auf `card`, nicht auf `soft` (im Dunkelmodus sonst braun).
    static let soft = adaptive(Palette.soft)
    static let border = adaptive(Palette.border)
    /// Tomate als Text-, Link- und Fehlerfarbe; dunkel aufgehellt für Kontrast.
    static let accent = adaptive(Palette.accent)
    /// Fläche für Hauptaktionen mit weißer Schrift (5,5:1 in beiden Modi).
    static let action = adaptive(Palette.action)
    /// Angebotspreis auf Produktkarten (docs/UX_V3_EINFACH.md „Angebote auf Produktkarten einheitlich“).
    static let offerPrice = adaptive(Palette.offerPrice)
    /// Dezente Fläche für ein Angebot hinter Preis und Rabatt (Listenzeilen und Produktseite, nicht auf Kacheln).
    static let offerTint = action.opacity(0.10)
    /// Ersparnis und Erfolg.
    static let savings = adaptive(Palette.savings)
    /// Warmer Nebentext statt System-Grau.
    static let inkSecondary = adaptive(Palette.inkSecondary)
    /// Warnfarbe, z. B. für alte Preise.
    static let warning = adaptive(Palette.warning)

    /// Kräftiges Butter: Listen-Karte auf der Startseite, Bestpreis-Karte, Standort-Pille.
    static let butter = adaptive(Palette.butter)
    /// Bildfläche auf Karten ohne Foto, kleine graue Marken.
    static let tile = adaptive(Palette.tile)
    /// Unterkante des cremefarbenen Kopfs der Startseite.
    static let chromeLine = adaptive(Palette.chromeLine)
    /// Trennlinie in Karten.
    static let divider = adaptive(Palette.divider)
    /// Unterkante weißer Felder auf Creme (Suchfeld im Startkopf).
    static let fieldShadow = adaptive(Palette.fieldShadow)
    /// Ring der Wortmarke.
    static let ring = adaptive(Palette.ring)
    /// Helle Minze für Ersparnis-Hinweise; Schrift darauf in `savings`.
    static let savingsSoft = adaptive(Palette.savingsSoft)
    /// Grüne Fläche mit weißer Schrift (Haken, Fortschritt).
    static let savingsFill = adaptive(Palette.savingsFill)
    /// Fehler und Löschen.
    static let danger = adaptive(Palette.danger)
    static let dangerSoft = adaptive(Palette.dangerSoft)
    static let warningSoft = adaptive(Palette.warningSoft)
    static let warningBorder = adaptive(Palette.warningBorder)
    /// Leerer Abhaken-Kreis.
    static let checkRing = adaptive(Palette.checkRing)
    /// Hintergrund einer ungelesenen Benachrichtigung.
    static let unread = adaptive(Palette.unread)
    static let chevron = adaptive(Palette.chevron)
    /// Gewählte Chips: dunkle Fläche, helle Schrift (im Dunkelmodus umgekehrt).
    static let inverse = adaptive(Palette.inverse)
    static let onInverse = adaptive(Palette.onInverse)

    static let pastelMint = adaptive(Palette.pastelMint)
    static let pastelButter = adaptive(Palette.pastelButter)
    static let pastelPeach = adaptive(Palette.pastelPeach)
    static let pastelLavender = adaptive(Palette.pastelLavender)
    static let pastelWhite = adaptive(Palette.pastelWhite)

    static let tintOrange = adaptive(Palette.tintOrange)
    static let tintRed = adaptive(Palette.tintRed)
    static let tintGreen = adaptive(Palette.tintGreen)
    static let tintBlue = adaptive(Palette.tintBlue)
    static let tintViolet = adaptive(Palette.tintViolet)
    static let tintTeal = adaptive(Palette.tintTeal)
    static let tintGray = adaptive(Palette.tintGray)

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
    private let title: LocalizedStringKey
    private let content: Content

    init(_ title: LocalizedStringKey, @ViewBuilder content: () -> Content) {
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
