import Foundation
import Testing
import UIKit
@testable import Preisfuchs

@Suite("Darstellung, Farben und kurze Texte")
struct AppearanceAndPaletteTests {
    @Test("Darstellung heißt Automatisch, Hell, Dunkel; gespeicherte Werte bleiben gültig")
    func appearanceTitlesAndStoredValues() {
        #expect(AppearancePreference.allCases.map(\.title) == ["Automatisch", "Hell", "Dunkel"])
        #expect(AppearancePreference(rawValue: "system") == .system)
        #expect(AppearancePreference.system.colorScheme == nil)
    }

    @Test("Automatisch setzt das Fenster auf das System zurück")
    func appearanceInterfaceStyles() {
        #expect(AppearancePreference.system.interfaceStyle == .unspecified)
        #expect(AppearancePreference.light.interfaceStyle == .light)
        #expect(AppearancePreference.dark.interfaceStyle == .dark)
    }

    @Test("Text auf Seite, Leiste, Karte und Butter erreicht mindestens 4,5:1", arguments: [false, true])
    func textContrast(dark: Bool) {
        let texts = [Palette.ink, Palette.inkSecondary, Palette.accent, Palette.savings, Palette.warning]
        let grounds = [Palette.paper, Palette.chrome, Palette.card, Palette.soft]
        for text in texts {
            for ground in grounds {
                let ratio = Self.contrast(Self.value(text, dark: dark), Self.value(ground, dark: dark))
                #expect(ratio >= 4.5, "\(String(text.light, radix: 16)) auf \(String(ground.light, radix: 16)): \(ratio)")
            }
        }
    }

    @Test("Weiße Schrift auf der Aktionsfläche erreicht mindestens 4,5:1")
    func actionContrast() {
        #expect(Self.contrast(0xFFFFFF, Palette.action.light) >= 4.5)
        #expect(Self.contrast(0xFFFFFF, Palette.action.dark) >= 4.5)
    }

    @Test("Seite und Leisten wie Website und Android-App, kein reines Schwarz")
    func decidedPalette() {
        #expect(Palette.paper == ColorPair(light: 0xFAF7F2, dark: 0x1A1323))
        #expect(Palette.chrome == ColorPair(light: 0xFFF1DE, dark: 0x241A30))
        #expect(Palette.card == ColorPair(light: 0xFFFFFF, dark: 0x2C2139))
        #expect(Palette.accent == ColorPair(light: 0xB32E18, dark: 0xFF8F73))
    }

    @Test("Ergebnis-Knopf im Filter unterscheidet Einzahl und Mehrzahl")
    @MainActor
    func filterResultsTitle() {
        #expect(FilterSheet.resultsTitle(count: 1) == "1 Ergebnis zeigen")
        #expect(FilterSheet.resultsTitle(count: 0) == "0 Ergebnisse zeigen")
        #expect(FilterSheet.resultsTitle(count: 12) == "12 Ergebnisse zeigen")
    }

    @Test("Anmeldung aus dem Profil spricht nicht von einer Nutzermeldung")
    func loginIntro() {
        #expect(!LoginPurpose.account.intro.contains("Nutzermeldung"))
        #expect(LoginPurpose.report.intro.contains("Nutzermeldung"))
    }

    private static func value(_ pair: ColorPair, dark: Bool) -> UInt32 { dark ? pair.dark : pair.light }

    /// WCAG-2-Kontrast zweier Farben (0xRRGGBB).
    private static func contrast(_ first: UInt32, _ second: UInt32) -> Double {
        let lighter = max(luminance(first), luminance(second))
        let darker = min(luminance(first), luminance(second))
        return (lighter + 0.05) / (darker + 0.05)
    }

    private static func luminance(_ hex: UInt32) -> Double {
        func channel(_ value: UInt32) -> Double {
            let c = Double(value & 0xFF) / 255
            return c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * channel(hex >> 16) + 0.7152 * channel(hex >> 8) + 0.0722 * channel(hex)
    }
}
