import Foundation

/// Wann Korblo um eine Bewertung im Store bittet (Auftrag A5, docs/MARKETING.md): frühestens nach dem zweiten
/// abgeschlossenen Einkauf und höchstens dreimal in zwölf Monaten. Gefragt wird nur mit der Abfrage des
/// Systems; dafür merkt sich die App genau diese zwei Werte auf dem Gerät.
public struct ReviewPrompt: Codable, Equatable, Sendable {
    /// Abgeschlossene Einkäufe, nach denen frühestens gefragt wird.
    public static let minimumTrips = 2
    /// Tage zwischen zwei Anfragen: ein Drittel Jahr, also höchstens drei Anfragen in zwölf Monaten.
    public static let daysBetweenRequests = 122

    /// Abgeschlossene Einkäufe auf diesem Gerät.
    public private(set) var completedTrips: Int
    /// Zeitpunkt der letzten Anfrage; nil, solange noch nie gefragt wurde.
    public private(set) var lastRequest: Date?

    public init(completedTrips: Int = 0, lastRequest: Date? = nil) {
        self.completedTrips = max(0, completedTrips)
        self.lastRequest = lastRequest
    }

    /// Darf jetzt gefragt werden? Eine Anfrage in der Zukunft (verstellte Uhr) zählt wie eine von eben.
    public func shouldAsk(now: Date) -> Bool {
        guard completedTrips >= Self.minimumTrips else { return false }
        guard let lastRequest else { return true }
        return now.timeIntervalSince(lastRequest) >= Double(Self.daysBetweenRequests) * 86_400
    }

    /// Ein Einkauf ist abgeschlossen.
    public mutating func recordTrip() {
        if completedTrips < Int.max { completedTrips += 1 }
    }

    /// Die Abfrage des Systems wurde ausgelöst.
    public mutating func recordRequest(at now: Date) {
        lastRequest = now
    }
}
