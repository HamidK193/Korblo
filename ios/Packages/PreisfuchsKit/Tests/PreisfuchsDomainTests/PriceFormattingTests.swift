import Foundation
import PreisfuchsDomain
import Testing

@Suite("Datumsformate am Preis")
struct PriceFormattingTests {
    @Test("Kalendertag kurz wie am Preis, nicht im ISO-Format")
    func shortLocalDate() throws {
        let day = try #require(LocalDate(string: "2026-12-09"))
        #expect(PriceFormatting.shortDate(day) == "09.12.26")
    }

    @Test("Kurzes Datum mit führenden Nullen und zweistelligem Jahr")
    func shortLocalDatePadsDayMonthAndYear() throws {
        let day = try #require(LocalDate(string: "2031-01-05"))
        #expect(PriceFormatting.shortDate(day) == "05.01.31")
    }

    @Test("Kalendertag und Zeitpunkt ergeben dasselbe kurze Datum")
    func localDateMatchesDateFormat() throws {
        let day = try #require(LocalDate(string: "2026-03-29"))
        #expect(PriceFormatting.shortDate(day) == PriceFormatting.shortDate(day.startOfDay()))
    }
}
