import Foundation
import PreisfuchsDomain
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

enum AppLanguage: String, CaseIterable, Sendable {
    case de, en, tr

    var locale: Locale { Locale(identifier: rawValue) }

    /// Übersetzt redaktionelle Texte. Werte wie Namen und PLZ gehen nur als Argumente ein.
    func text(_ key: String, fallback: String? = nil, _ arguments: CVarArg...) -> String {
        let german = Self.bundles[.de]?.localizedString(forKey: key, value: fallback ?? key, table: nil)
            ?? fallback ?? key
        let format = Self.bundles[self]?.localizedString(forKey: key, value: german, table: nil) ?? german
        return arguments.isEmpty ? format : String(format: format, locale: locale, arguments: arguments)
    }

    func itemCount(_ count: Int) -> String {
        count == 1 ? text("1 Artikel") : text("%lld Artikel", fallback: "%lld Artikel", count)
    }

    func memberCount(_ count: Int) -> String {
        count == 1 ? text("1 Mitglied") : text("%lld Mitglieder", fallback: "%lld Mitglieder", count)
    }

    func sharedBasketCount(_ count: Int) -> String {
        count == 1 ? text("1 gemeinsamer Korb") : text("%lld gemeinsame Körbe", fallback: "%lld gemeinsame Körbe", count)
    }

    func sharedWith(_ names: [String]) -> String? {
        let names = names.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        guard let first = names.first else { return nil }
        switch names.count {
        case 1: return text("Gemeinsam mit %@", fallback: "Gemeinsam mit %@", first)
        case 2: return text("Gemeinsam mit %@ und %@", fallback: "Gemeinsam mit %@ und %@", first, names[1])
        default: return text("Gemeinsam mit %@ und %lld weiteren", fallback: "Gemeinsam mit %@ und %lld weiteren", first, names.count - 1)
        }
    }

    func planHeadline(_ plan: ListPlan) -> String {
        guard plan.usesLowestPrices, plan.storeIDs.count > 1 else { return text(plan.headline) }
        return text("Auf %lld Läden aufgeteilt", fallback: "Auf %lld Läden aufgeteilt", plan.storeIDs.count)
    }

    func partialTotal(_ plan: ListPlan) -> String? {
        guard !plan.isComplete else { return nil }
        return text("Teilsumme (%lld von %lld Artikeln)", fallback: "Teilsumme (%lld von %lld Artikeln)",
                    plan.pricedCount, plan.items.count)
    }

    private static let bundles: [AppLanguage: Bundle] = allCases.reduce(into: [:]) { bundles, language in
        if let url = Bundle.main.url(forResource: language.rawValue, withExtension: "lproj") {
            bundles[language] = Bundle(url: url)
        }
    }
}

extension EnvironmentValues {
    @Entry var appLanguage: AppLanguage = .de
}
