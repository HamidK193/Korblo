import Foundation
import PreisfuchsDomain
import Testing

@Suite("Bitte um Bewertung")
struct ReviewPromptTests {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)
    private func day(_ days: Double) -> Date { start.addingTimeInterval(days * 86_400) }

    @Test("Vor dem zweiten abgeschlossenen Einkauf wird nicht gefragt")
    func waitsForSecondTrip() {
        var prompt = ReviewPrompt()
        #expect(!prompt.shouldAsk(now: start))
        prompt.recordTrip()
        #expect(prompt.completedTrips == 1)
        #expect(!prompt.shouldAsk(now: start))
        prompt.recordTrip()
        #expect(prompt.shouldAsk(now: start))
    }

    @Test("Nach einer Anfrage ist ein Drittel Jahr Ruhe")
    func keepsDistanceBetweenRequests() {
        var prompt = ReviewPrompt(completedTrips: 5)
        prompt.recordRequest(at: start)
        #expect(!prompt.shouldAsk(now: start))
        #expect(!prompt.shouldAsk(now: day(121.9)))
        #expect(prompt.shouldAsk(now: day(122)))
        // Verstellte Uhr: Die letzte Anfrage liegt scheinbar in der Zukunft.
        #expect(!prompt.shouldAsk(now: day(-30)))
    }

    @Test("In zwölf Monaten kommen höchstens drei Anfragen zusammen")
    func atMostThreeRequestsPerYear() {
        var prompt = ReviewPrompt()
        var requests: [Double] = []
        // Jeden Tag ein Einkauf, zwei Jahre lang.
        for offset in 0..<730 {
            prompt.recordTrip()
            if prompt.shouldAsk(now: day(Double(offset))) {
                prompt.recordRequest(at: day(Double(offset)))
                requests.append(Double(offset))
            }
        }
        #expect(requests.first == 1)
        for first in requests {
            #expect(requests.filter { $0 >= first && $0 < first + 365 }.count <= 3)
        }
    }

    @Test("Der Stand lässt sich speichern und wieder lesen")
    func roundTrip() throws {
        var prompt = ReviewPrompt(completedTrips: -4)
        #expect(prompt.completedTrips == 0)
        prompt.recordTrip()
        prompt.recordTrip()
        prompt.recordRequest(at: start)
        let data = try JSONEncoder().encode(prompt)
        #expect(try JSONDecoder().decode(ReviewPrompt.self, from: data) == prompt)
    }
}
