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

    @Test("Zeitpunkte zählen nach dem Kalendertag in Berlin, lang und kurz")
    func berlinCalendarDay() throws {
        // 23:30 UTC am 8. Dezember ist in Berlin schon der 9. Dezember.
        let lateEvening = try #require(ISO8601DateFormatter().date(from: "2026-12-08T23:30:00Z"))
        #expect(PriceFormatting.date(lateEvening) == "09.12.2026")
        #expect(PriceFormatting.shortDate(lateEvening) == "09.12.26")
        // Sommerzeit: 22:30 UTC am 30. Juni ist 00:30 am 1. Juli.
        let summer = try #require(ISO8601DateFormatter().date(from: "2027-06-30T22:30:00Z"))
        #expect(PriceFormatting.date(summer) == "01.07.2027")
        #expect(PriceFormatting.shortDate(summer) == "01.07.27")
        let morning = try #require(ISO8601DateFormatter().date(from: "2026-01-05T08:00:00Z"))
        #expect(PriceFormatting.date(morning) == "05.01.2026")
    }
}
