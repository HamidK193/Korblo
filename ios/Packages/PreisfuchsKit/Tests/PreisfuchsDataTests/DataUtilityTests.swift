import Foundation
import PreisfuchsData
import Testing

@Suite("PreisfuchsData-Helfer")
struct DataUtilityTests {
    @Test("FlexibleNumber liest Zahlen, Dezimalstrings und Exponentialnotation")
    func flexibleNumberDecoding() throws {
        #expect(try decodeNumber("\"5E+2\"") == Decimal(500))
        #expect(try decodeNumber("\"1E+3\"") == Decimal(1_000))
        #expect(try decodeNumber("\"2.5E-1\"") == Decimal(string: "0.25"))
        #expect(try decodeNumber("\"250\"") == Decimal(250))
        #expect(try decodeNumber("\"1.5\"") == Decimal(string: "1.5"))
        #expect(try decodeNumber("500") == Decimal(500))
    }

    @Test("Ungültige und fehlende optionale Zahlen ergeben nil")
    func flexibleNumberInvalidInput() throws {
        let decoder = JSONDecoder()
        #expect(try decoder.decode(FlexibleNumber?.self, from: Data("null".utf8)) == nil)
        #expect((try? decoder.decode(FlexibleNumber?.self, from: Data("\"abc\"".utf8))) == nil)
    }

    @Test("AppConfig verlangt einen vollständigen Supabase-Host und Anon-Key")
    func appConfigValidation() {
        #expect(AppConfig(info: [:]) == nil)
        #expect(AppConfig(info: [
            "PFSupabaseHost": "YOUR-PROJECT.supabase.co",
            "PFSupabaseAnonKey": "YOUR-ANON-KEY"
        ]) == nil)
        #expect(AppConfig(info: [
            "PFSupabaseHost": "example.supabase.co/path",
            "PFSupabaseAnonKey": "anon-example"
        ]) == nil)

        let config = AppConfig(info: [
            "PFSupabaseHost": "example.supabase.co",
            "PFSupabaseAnonKey": "anon-example"
        ])
        #expect(config?.supabaseURL.absoluteString == "https://example.supabase.co")
        #expect(config?.anonKey == "anon-example")
    }

    @Test("E-Mail wird normalisiert und unvollständige Eingaben werden abgelehnt")
    func emailNormalization() {
        #expect(LoginInput.normalizedEmail("  User+Test@Example.COM  ") == "user+test@example.com")
        #expect(LoginInput.normalizedEmail("no-at-sign") == nil)
        #expect(LoginInput.normalizedEmail("user@localhost") == nil)
        #expect(LoginInput.normalizedEmail("user name@example.com") == nil)
    }

    @Test("OTP akzeptiert genau sechs ASCII-Ziffern")
    func otpRequiresExactlySixAsciiDigits() {
        #expect(LoginInput.isValidCode("012345"))
        #expect(!LoginInput.isValidCode("12345"))
        #expect(!LoginInput.isValidCode("1234567"))
        #expect(!LoginInput.isValidCode("12 456"))
        #expect(!LoginInput.isValidCode("١٢٣٤٥٦"))
    }

    @Test("Auth-Fehler liefern kurze deutsche UI-Texte")
    func authFailuresHaveUserMessages() {
        #expect(AuthFailure.invalidCode.userMessage.contains("sechs Ziffern"))
        #expect(AuthFailure.expired.userMessage.contains("abgelaufen"))
        #expect(AuthFailure.unknown("sensitive detail").userMessage.contains("später erneut"))
        #expect(!AuthFailure.unknown("sensitive detail").userMessage.contains("sensitive detail"))
        #expect(AuthFailure.cancelled.userMessage == "Anmeldung abgebrochen.")
    }

    @Test("Anbieter in der Reihenfolge Apple, Google und mit Android-Wortlaut")
    func socialProviders() {
        #expect(SocialProvider.allCases == [.apple, .google])
        #expect(SocialProvider.apple.failureMessage == "Die Anmeldung mit Apple hat nicht geklappt.")
        #expect(SocialProvider.google.failureMessage == "Die Anmeldung mit Google hat nicht geklappt.")
        #expect(SocialProvider.google.rawValue == "google")
    }

    @Test("Leere Abfrage beendet die Paginierung")
    func emptyPageStopsLoading() async throws {
        let result = try await PagedLoader.loadAll(pageSize: 2) { from, _ in
            from == 0 ? [1, 2] : []
        }

        #expect(result.items == [1, 2])
        #expect(!result.truncated)
    }

    @Test("Letzte Teilseite wird als vollständig erkannt")
    func partialLastPageStopsLoading() async throws {
        let result = try await PagedLoader.loadAll(pageSize: 2) { from, _ in
            switch from {
            case 0: [1, 2]
            case 2: [3]
            default: []
            }
        }

        #expect(result.items == [1, 2, 3])
        #expect(!result.truncated)
    }

    @Test("Erreicht ein voller letzter Abruf das Seitenlimit, ist das Ergebnis gekürzt")
    func pageLimitMarksResultTruncated() async throws {
        let result = try await PagedLoader.loadAll(pageSize: 2, maxPages: 2) { from, _ in
            [from, from + 1]
        }

        #expect(result.items == [0, 1, 2, 3])
        #expect(result.truncated)
    }

    @Test("Ladefehler werden weitergereicht")
    func pageErrorPropagates() async {
        do {
            _ = try await PagedLoader.loadAll(
                pageSize: 2,
                fetchPage: { _, _ -> [Int] in throw SampleError.failed }
            )
            #expect(Bool(false))
        } catch let error as SampleError {
            #expect(error == .failed)
        } catch {
            #expect(Bool(false))
        }
    }
}

private enum SampleError: Error, Equatable {
    case failed
}

private func decodeNumber(_ json: String) throws -> Decimal {
    let number = try JSONDecoder().decode(FlexibleNumber.self, from: Data(json.utf8))
    return number.value
}
