import Foundation

public struct DailyPriceMinimum: Identifiable, Hashable, Sendable {
    public var id: Date { date }
    public let date: Date
    public let observation: PriceObservation
    public var price: Decimal { observation.price }

    public init(date: Date, observation: PriceObservation) {
        self.date = date
        self.observation = observation
    }
}

/// Historical observations, rather than a claim about currently available prices.
public enum PriceHistory {
    public static let windowDays = 90

    /// Includes today and the preceding 89 calendar days in the supplied calendar.
    /// Expired offers remain part of history; app and personalized prices do not.
    public static func dailyMinima(
        observations: [PriceObservation],
        now: Date = .now,
        calendar: Calendar = .preisfuchs
    ) -> [DailyPriceMinimum] {
        let eligible = observationsInWindow(observations, now: now, calendar: calendar)
        let grouped = Dictionary(grouping: eligible) { calendar.startOfDay(for: $0.observedAt) }
        return grouped.compactMap { day, observations in
            observations.min(by: minimumOrder).map { DailyPriceMinimum(date: day, observation: $0) }
        }.sorted { $0.date < $1.date }
    }

    /// The newest eligible observation, which need not be a day's cheapest one.
    public static func latestObservation(
        observations: [PriceObservation],
        now: Date = .now,
        calendar: Calendar = .preisfuchs
    ) -> PriceObservation? {
        observationsInWindow(observations, now: now, calendar: calendar).sorted {
            if $0.observedAt != $1.observedAt { return $0.observedAt > $1.observedAt }
            return $0.id < $1.id
        }.first
    }

    private static func observationsInWindow(
        _ observations: [PriceObservation], now: Date, calendar: Calendar
    ) -> [PriceObservation] {
        let today = calendar.startOfDay(for: now)
        guard let start = calendar.date(byAdding: .day, value: -(windowDays - 1), to: today) else { return [] }
        return observations.filter {
            !$0.price.isNaN && $0.price > 0
                && $0.observedAt >= start && $0.observedAt <= now
                && !$0.isAppDiscount && $0.personalized != true
        }
    }

    private static func minimumOrder(_ left: PriceObservation, _ right: PriceObservation) -> Bool {
        if left.price != right.price { return left.price < right.price }
        if left.observedAt != right.observedAt { return left.observedAt > right.observedAt }
        return left.id < right.id
    }
}
