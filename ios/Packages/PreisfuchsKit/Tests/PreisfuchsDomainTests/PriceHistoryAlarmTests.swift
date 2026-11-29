import Foundation
import PreisfuchsDomain
import Testing

@Suite("Preisverlauf")
struct PriceHistoryTests {
    @Test("Tagesminima sind nach Berliner Kalendertag sortiert")
    func dailyMinima() {
        let observations = [
            historyObservation("today-high", price: "1.50", at: "2026-11-29T09:00:00Z"),
            historyObservation("today-low", price: "1.00", at: "2026-11-29T08:00:00Z"),
            historyObservation("yesterday", price: "1.10", at: "2026-11-28T12:00:00Z")
        ]
        let result = PriceHistory.dailyMinima(observations: observations, now: historyDate("2026-11-29T12:00:00Z"))
        #expect(result.map(\.observation.id) == ["yesterday", "today-low"])
        #expect(result.map(\.price) == [Decimal(string: "1.10")!, Decimal(1)])
        #expect(result.allSatisfy { $0.id == $0.date })
    }

    @Test("90-Tage-Fenster umfasst heute und 89 vorherige Kalendertage")
    func windowBoundaries() throws {
        let calendar = Calendar.preisfuchs
        let now = historyDate("2026-11-29T12:00:00Z")
        let start = try #require(calendar.date(byAdding: .day, value: -89, to: calendar.startOfDay(for: now)))
        let observations = [
            historyObservation("first", at: start),
            historyObservation("too-old", at: start.addingTimeInterval(-1)),
            historyObservation("now", at: now),
            historyObservation("future", at: now.addingTimeInterval(1))
        ]
        #expect(PriceHistory.dailyMinima(observations: observations, now: now).map(\.observation.id) == ["first", "now"])
    }

    @Test("Sommerzeitwechsel trennt Beobachtungen desselben Tages nicht")
    func daylightSavingTime() {
        let observations = [
            historyObservation("before-clock-change", price: "2", at: "2026-03-29T00:30:00Z"),
            historyObservation("after-clock-change", price: "1", at: "2026-03-29T01:30:00Z"),
            historyObservation("next-day", price: "3", at: "2026-03-29T22:30:00Z")
        ]
        let result = PriceHistory.dailyMinima(observations: observations, now: historyDate("2026-03-30T12:00:00Z"))
        #expect(result.map(\.observation.id) == ["after-clock-change", "next-day"])
        #expect(result[1].date.timeIntervalSince(result[0].date) == 23 * 60 * 60)
    }

    @Test("Historische Angebote bleiben sichtbar, eingeschränkte und ungültige Preise nicht")
    func historicalEligibility() {
        let observedAt = historyDate("2026-11-28T12:00:00Z")
        let expired = PriceObservation(
            id: "expired", retailer: "Rewe", storeLocation: "Deutschland", price: 2,
            observedAt: observedAt, source: "Test", sourceDetail: "Angebot", confidence: 1,
            offerType: "sale", validUntil: LocalDate(string: "2026-11-28")
        )
        let app = PriceObservation(
            id: "app", retailer: "Lidl", storeLocation: "Deutschland", price: 1,
            observedAt: observedAt, source: "Test", sourceDetail: "App", confidence: 1, requiresApp: true
        )
        let personalized = PriceObservation(
            id: "personalized", retailer: "Aldi Nord", storeLocation: "Deutschland", price: 1,
            observedAt: observedAt, source: "Test", sourceDetail: "Persönlich", confidence: 1, personalized: true
        )
        let invalid = [Decimal.zero, Decimal(-1), Decimal.nan].enumerated().map { offset, price in
            historyObservation("invalid-\(offset)", price: price, at: observedAt)
        }
        let result = PriceHistory.dailyMinima(observations: [expired, app, personalized] + invalid, now: historyDate("2026-11-29T12:00:00Z"))
        #expect(result.map(\.observation.id) == ["expired"])
    }

    @Test("Jüngste Quelle stammt auch von einer teureren Beobachtung am selben Tag")
    func newestProvenance() {
        let observations = [
            historyObservation("cheapest", price: "1", at: "2026-11-29T08:00:00Z"),
            historyObservation("newest", price: "2", at: "2026-11-29T09:00:00Z")
        ]
        let now = historyDate("2026-11-29T12:00:00Z")
        #expect(PriceHistory.dailyMinima(observations: observations, now: now).first?.observation.id == "cheapest")
        #expect(PriceHistory.latestObservation(observations: observations, now: now)?.id == "newest")
    }

    @Test("Gleiche Preise und Zeiten haben unabhängig von der Reihenfolge dieselbe Auswahl")
    func deterministicTies() {
        let observations = [historyObservation("b"), historyObservation("a")]
        let now = historyDate("2026-11-29T12:00:00Z")
        #expect(PriceHistory.dailyMinima(observations: observations, now: now).first?.observation.id == "a")
        #expect(PriceHistory.dailyMinima(observations: Array(observations.reversed()), now: now).first?.observation.id == "a")
    }

    @Test("Leere Daten ergeben keinen Verlauf und keine Quelle")
    func emptyHistory() {
        #expect(PriceHistory.dailyMinima(observations: []).isEmpty)
        #expect(PriceHistory.latestObservation(observations: []) == nil)
    }
}

@Suite("Lokaler Preisalarm")
struct PriceAlarmTests {
    @Test("Zielpreis muss größer als null und kleiner als 200 sein", arguments: [Decimal.zero, Decimal(-1), Decimal(200), Decimal(201), Decimal.nan])
    func invalidTargets(_ target: Decimal) {
        #expect(PriceAlarm(productID: "milk", targetPrice: target) == nil)
    }

    @Test("Gültige Euro-Eingaben werden vollständig gelesen", arguments: ["0,01", "0.01", "1", "1,5", "199,99", " 2,50 "])
    func validInput(_ input: String) {
        #expect(PriceAlarm.parseTarget(input) != nil)
    }

    @Test("Komma und Punkt ergeben denselben Eurobetrag")
    func decimalSeparator() {
        #expect(PriceAlarm.parseTarget("1,50") == Decimal(string: "1.50"))
        #expect(PriceAlarm.parseTarget("1,50") == PriceAlarm.parseTarget("1.50"))
    }

    @Test("Ungültige oder mehrdeutige Euro-Eingaben werden abgelehnt", arguments: ["", "0", "200", "-1", "+1", "1e2", "1,234", "1.000,00", "1,", ".1", "NaN", "2 Euro", "1 2", "1,2.3"])
    func invalidInput(_ input: String) {
        #expect(PriceAlarm.parseTarget(input) == nil)
    }

    @Test("Genau Zielpreis und niedrigere Preise lösen aus")
    func targetBoundary() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: Decimal(string: "1.50")!))
        let now = historyDate("2026-11-29T12:00:00Z")
        #expect(alarm.match(in: historyProduct([historyObservation("equal", price: "1.50")]), now: now)?.id == "equal")
        #expect(alarm.match(in: historyProduct([historyObservation("lower", price: "1.49")]), now: now)?.id == "lower")
        #expect(alarm.match(in: historyProduct([historyObservation("higher", price: "1.51")]), now: now) == nil)
    }

    @Test("Nur der neueste Vergleichspreis je Markt löst aus")
    func latestPriceWins() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: 1))
        let observations = [
            historyObservation("old-low", price: "0.50", at: "2026-11-27T12:00:00Z"),
            historyObservation("new-high", price: "2", at: "2026-11-28T12:00:00Z")
        ]
        #expect(alarm.match(in: historyProduct(observations), now: historyDate("2026-11-29T12:00:00Z")) == nil)
    }

    @Test("Zukünftige Beobachtungen lösen nicht aus und verdecken keinen gültigen Preis")
    func futurePrices() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: 1))
        let observations = [
            historyObservation("future", price: "0.50", at: "2026-11-30T12:00:00Z"),
            historyObservation("valid", price: "1", at: "2026-11-28T12:00:00Z")
        ]
        let now = historyDate("2026-11-29T12:00:00Z")
        #expect(alarm.match(in: historyProduct([observations[0]]), now: now) == nil)
        #expect(alarm.match(in: historyProduct(observations), now: now)?.id == "valid")
    }

    @Test("Ältere Vergleichspreise ohne Angebotsende dürfen auslösen")
    func olderObservationRemainsEligible() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: 1))
        let product = historyProduct([historyObservation("older", at: "2026-09-30T12:00:00Z")])
        #expect(alarm.match(in: product, now: historyDate("2026-11-29T12:00:00Z")) != nil)
    }

    @Test("Abgelaufene Angebote und App-Preise lösen nicht aus")
    func inactiveAndRestrictedPrices() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: 2))
        let now = historyDate("2026-11-29T12:00:00Z")
        let expired = PriceObservation(
            id: "expired", retailer: "Rewe", storeLocation: "Deutschland", price: 1,
            observedAt: historyDate("2026-11-28T12:00:00Z"), source: "Test", sourceDetail: "", confidence: 1,
            validUntil: LocalDate(string: "2026-11-28")
        )
        let app = PriceObservation(
            id: "app", retailer: "Lidl", storeLocation: "Deutschland", price: 1,
            observedAt: historyDate("2026-11-28T12:00:00Z"), source: "Test", sourceDetail: "", confidence: 1,
            requiresApp: true
        )
        #expect(alarm.match(in: historyProduct([expired, app]), now: now) == nil)
    }

    @Test("Ungültige Beobachtungspreise lösen nicht aus")
    func invalidObservationPrices() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: 2))
        let at = historyDate("2026-11-28T12:00:00Z")
        for price in [Decimal.zero, Decimal(-1), Decimal.nan] {
            #expect(alarm.match(in: historyProduct([historyObservation("invalid", price: price, at: at)]), now: historyDate("2026-11-29T12:00:00Z")) == nil)
        }
    }

    @Test("Ein Alarm gilt nur für seine Produkt-ID")
    func productIdentity() throws {
        let alarm = try #require(PriceAlarm(productID: "other", targetPrice: 2))
        #expect(alarm.match(in: historyProduct([historyObservation("price")]), now: historyDate("2026-11-29T12:00:00Z")) == nil)
    }

    @Test("Lokale Alarme lassen sich verlustfrei speichern")
    func roundTrip() throws {
        let alarm = try #require(PriceAlarm(productID: "milk", targetPrice: Decimal(string: "0.99")!, notificationsEnabled: true))
        let data = try JSONEncoder().encode(alarm)
        #expect(try JSONDecoder().decode(PriceAlarm.self, from: data) == alarm)
    }

    @Test("Gespeicherte ungültige Zielpreise werden nicht reaktiviert")
    func invalidStoredAlarm() {
        let data = Data(#"{"productID":"milk","targetPrice":200,"notificationsEnabled":false}"#.utf8)
        #expect(throws: DecodingError.self) { try JSONDecoder().decode(PriceAlarm.self, from: data) }
    }
}

private func historyProduct(_ prices: [PriceObservation]) -> GroceryProduct {
    GroceryProduct(id: "milk", name: "Milch", category: "Molkerei", packageSize: "1 l", symbolName: "carton", prices: prices)
}

private func historyObservation(_ id: String, price: String = "1", at: String = "2026-11-28T12:00:00Z") -> PriceObservation {
    historyObservation(id, price: Decimal(string: price)!, at: historyDate(at))
}

private func historyObservation(_ id: String, price: Decimal = 1, at: Date) -> PriceObservation {
    PriceObservation(id: id, retailer: "Rewe", storeLocation: "Deutschland", price: price, observedAt: at, source: "Test \(id)", sourceDetail: "Testbeobachtung", confidence: 1)
}

private func historyDate(_ value: String) -> Date {
    ISO8601DateFormatter().date(from: value)!
}
