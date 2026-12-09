import SwiftUI
import UIKit

/// Korblo-Palette (docs/BRANDING.md): Aubergine, Creme, Butter, Tomate, Minze.
enum AppColors {
    static let ink = adaptive(0x2D1B3D, 0xFFF3E6)
    static let paper = adaptive(0xFFFCF7, 0x221830)
    static let soft = adaptive(0xFFF0CC, 0x33263F)
    static let border = adaptive(0xEEDFCB, 0x4E3D5A)
    /// Tomate als Text- und Symbolfarbe; dunkel aufgehellt für Kontrast.
    static let accent = adaptive(0xB32E18, 0xFF9A80)
    /// Fläche für Hauptaktionen mit weißer Schrift (Kontrast 5,4:1).
    static let action = Color(red: 194.0 / 255, green: 52.0 / 255, blue: 29.0 / 255)
    static let savings = adaptive(0x1F6B4A, 0xA6E8C8)
    /// Warmer Nebentext statt System-Grau (7,5:1 auf Creme, 9,1:1 auf Aubergine).
    static let inkSecondary = adaptive(0x5E4D6B, 0xC9B8D6)
    /// Warnfarbe für alte Preise (6,7:1 auf Creme, 9,9:1 auf Aubergine).
    static let warning = adaptive(0x8A4B00, 0xFFB86B)

    private static func adaptive(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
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
