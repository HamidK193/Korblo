import SwiftUI
import UIKit

enum AppearancePreference: String, CaseIterable, Identifiable {
    // Der Rohwert „system“ bleibt, damit gespeicherte Auswahlen gültig bleiben.
    case system, light, dark

    static let storageKey = "korbwert.appearance"
    var id: String { rawValue }

    var title: String {
        switch self {
        case .system: "Automatisch"
        case .light: "Hell"
        case .dark: "Dunkel"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }

    var interfaceStyle: UIUserInterfaceStyle {
        switch self {
        case .system: .unspecified
        case .light: .light
        case .dark: .dark
        }
    }

    /// Setzt die Darstellung an allen Fenstern. `preferredColorScheme(nil)` setzt eine vorherige
    /// feste Wahl unter iOS 17/18 nicht immer zurück; über das Fenster folgt „Automatisch“ sofort
    /// wieder dem System, auch in offenen Sheets und Hinweisen.
    @MainActor
    static func apply(_ rawValue: String) {
        let style = (AppearancePreference(rawValue: rawValue) ?? .system).interfaceStyle
        for scene in UIApplication.shared.connectedScenes {
            guard let windowScene = scene as? UIWindowScene else { continue }
            for window in windowScene.windows where window.overrideUserInterfaceStyle != style {
                window.overrideUserInterfaceStyle = style
            }
        }
    }
}
