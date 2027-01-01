import Foundation

/// Startargumente für UI-Tests und Screenshots in CI. Im Store-Build setzt sie niemand.
///
/// - `--demo-data`: Beispielbeobachtungen statt Server (`AppEnvironment.bootstrap`).
/// - `--skip-intro`: ohne Start-Animation.
/// - `--hold-intro`: Start-Animation bleibt stehen, bis man sie antippt (für Bilder der Animation).
/// - `--skip-onboarding`: ohne Einführung, ohne den gespeicherten Stand zu ändern.
/// - `--reset-onboarding`: Einführung wieder zeigen (löscht den gespeicherten Stand).
/// - `--appearance=dark` / `--appearance=light`: feste Darstellung für diesen Start.
/// - `--tab=Suche`: startet auf diesem Tab (Start, Suche, Angebote, Korb, Profil).
/// - `--undo-seconds=20`: „Rückgängig“ bleibt so lange stehen (langsame CI-Simulatoren brauchen mehr als 5 Sekunden).
/// - `--legacy-start`: Start ohne `start_page`, Reihen aus allen Preisen wie vor dem 14.12.2026 (Messung der Ladezeit).
/// - `--no-price-snapshot`: ohne den gespeicherten Preisstand vom letzten Start (Messung der Ladezeit).
/// - `--measure-start`: zeigt auf Start, nach wie vielen Sekunden die erste Reihe mit Bildern stand.
/// - `--reset-share-hint`: Hinweis-Karte „Zusammen einkaufen?“ im Korb wieder zeigen (löscht „geschlossen“).
/// - `--preview-offer-feed-ad`: nur im Debug-Build mit Beispieldaten, zeigt die Testanzeige im Angebotsfeed.
enum LaunchFlags {
    static let arguments: [String] = ProcessInfo.processInfo.arguments

    static var demoData: Bool { arguments.contains("--demo-data") }
    static var skipIntro: Bool { arguments.contains("--skip-intro") }
    static var holdIntro: Bool { arguments.contains("--hold-intro") }
    static var skipOnboarding: Bool { arguments.contains("--skip-onboarding") }
    static var resetOnboarding: Bool { arguments.contains("--reset-onboarding") }
    static var legacyStart: Bool { arguments.contains("--legacy-start") }
    static var noPriceSnapshot: Bool { arguments.contains("--no-price-snapshot") }
    static var measureStart: Bool { arguments.contains("--measure-start") }
    static var resetShareHint: Bool { arguments.contains("--reset-share-hint") }

    static func offerFeedAdPreview(in arguments: [String] = LaunchFlags.arguments) -> Bool {
        #if DEBUG
        arguments.contains("--demo-data") && arguments.contains("--preview-offer-feed-ad")
        #else
        false
        #endif
    }

    static var appearance: AppearancePreference? {
        value(of: "--appearance", in: arguments).flatMap(AppearancePreference.init(rawValue:))
    }

    static var startTab: AppTab? {
        value(of: "--tab", in: arguments).flatMap(AppTab.init(rawValue:))
    }

    static var undoSeconds: Int? {
        guard let seconds = value(of: "--undo-seconds", in: arguments).flatMap({ Int($0) }), seconds > 0 else { return nil }
        return seconds
    }

    /// Wert eines Arguments der Form `--name=wert`.
    static func value(of name: String, in arguments: [String]) -> String? {
        let prefix = name + "="
        return arguments.first { $0.hasPrefix(prefix) }.map { String($0.dropFirst(prefix.count)) }
    }
}
