import Foundation
import SwiftUI

enum LanguagePreference: String, CaseIterable, Identifiable {
    case system, de, en, tr

    static let storageKey = "korblo.language"
    static var isPreviewEnabled: Bool {
        Bundle.main.object(forInfoDictionaryKey: "PFLanguagePreviewEnabled") as? String == "YES"
    }

    var id: String { rawValue }

    func title(in language: AppLanguage) -> String {
        switch self {
        case .system: language.text("language.system", fallback: "System")
        case .de: "Deutsch"
        case .en: "English"
        case .tr: "Türkçe"
        }
    }

    func resolve(preferredLanguages: [String] = Locale.preferredLanguages) -> AppLanguage {
        if let explicit = AppLanguage(rawValue: rawValue) { return explicit }
        return preferredLanguages.lazy.compactMap { identifier in
            Locale(identifier: identifier).language.languageCode.flatMap { AppLanguage(rawValue: $0.identifier) }
        }.first ?? .de
    }
}

enum AppLanguage: String, Sendable {
    case de, en, tr

    var locale: Locale { Locale(identifier: rawValue) }

    /// Übersetzt redaktionelle Texte. Werte wie Namen und PLZ gehen nur als Argumente ein.
    func text(_ key: String, fallback: String? = nil, _ arguments: CVarArg...) -> String {
        let german = Self.bundles[.de]?.localizedString(forKey: key, value: fallback ?? key, table: nil)
            ?? fallback ?? key
        let format = Self.bundles[self]?.localizedString(forKey: key, value: german, table: nil) ?? german
        return arguments.isEmpty ? format : String(format: format, locale: locale, arguments: arguments)
    }

    private static let bundles: [AppLanguage: Bundle] = [.de, .en, .tr].reduce(into: [:]) { bundles, language in
        if let url = Bundle.main.url(forResource: language.rawValue, withExtension: "lproj") {
            bundles[language] = Bundle(url: url)
        }
    }
}

extension EnvironmentValues {
    @Entry var appLanguage: AppLanguage = .de
}
