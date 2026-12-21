import Foundation
import PreisfuchsData
import PreisfuchsDomain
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

    @Test func receiptErrorsLocalizePositionAndField() {
        let error = ReceiptFailure.invalidField("items.2.unit_price")
        #expect(AppLanguage.en.receiptError(error) == "Please check item 2 (Price).")
        #expect(AppLanguage.tr.receiptError(error) == "Lütfen 2 numaralı kalemi (Fiyat) kontrol et.")
        #expect(AppLanguage.de.receiptError(error) == error.userMessage)
        #expect(AppLanguage.en.receiptError(.invalidField("items.2")) == "Please check item 2.")
    }

    @Test
    @MainActor
    func localizedAlarmAndOfferKeepAmountsNamesAndDates() throws {
        let day = try #require(LocalDate(string: "2026-12-03"))
        let target = try #require(Decimal(string: "1.49"))
        let alert = PriceAlert(id: UUID(), itemID: "milk", itemName: "Milch", maxPrice: target)
        let amount = PriceAlertText.euro(target)
        #expect(AppLanguage.en.alarmCondition(alert) == "up to \(amount)")
        #expect(AppLanguage.tr.alarmPriceAt(amount, retailer: "Lidl") == "Lidl marketinde \(amount)")
        let price = PriceObservation(id: "price", retailer: "Markt", storeLocation: "12345",
                                     price: 1.49, observedAt: day.startOfDay(), source: "demo", sourceDetail: "demo",
                                     confidence: 1, requiresApp: true, appName: "Lidl Plus", personalized: true, validUntil: day)
        #expect(AppLanguage.en.offerConditions(for: price) == ["valid until 03.12.2026", "Only with Lidl Plus · personalised"])
        #expect(AppLanguage.en.observationDate(price.observedAt, stale: true) == "Observed on 03.12.2026, may be out of date")
        #expect(ObservedDate.text(for: price) == "03.12.26")
    }
}
