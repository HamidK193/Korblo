import Testing
@testable import Preisfuchs

struct LanguagePreferenceTests {
    @Test func systemUsesFirstSupportedLanguage() {
        #expect(LanguagePreference.system.resolve(preferredLanguages: ["fr-FR", "tr-TR", "en-US"]) == .tr)
        #expect(LanguagePreference.system.resolve(preferredLanguages: ["en-GB", "de-DE"]) == .en)
        #expect(LanguagePreference.system.resolve(preferredLanguages: ["es-ES", "fr-FR"]) == .de)
        #expect(LanguagePreference.system.resolve(preferredLanguages: []) == .de)
    }

    @Test func explicitChoiceOverridesSystem() {
        #expect(LanguagePreference.tr.resolve(preferredLanguages: ["en-US"]) == .tr)
        #expect(LanguagePreference.de.resolve(preferredLanguages: ["tr-TR"]) == .de)
    }

    @Test func catalogIncludesTranslationsAndGermanFallback() {
        #expect(AppLanguage.en.text("profile.language", fallback: "Sprache") == "Language")
        #expect(AppLanguage.tr.text("profile.language", fallback: "Sprache") == "Dil")
        #expect(AppLanguage.tr.text("test.missing", fallback: "Deutsch") == "Deutsch")
        #expect(AppLanguage.en.text("plus.price.year", fallback: "%@ pro Jahr", "12,34 €") == "12,34 € per year")
    }
}
