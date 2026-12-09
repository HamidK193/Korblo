import Foundation
import PreisfuchsDomain

/// Letzte erfolgreich geladene Preisbeobachtungen als JSON-Datei (Caches-Ordner), damit die App ohne Netz
/// mit Datum startet („Offline · zuletzt geladen 03.12.26“). Gelesene Daten heißen immer `.cached`, nie
/// `.live`: Es sind alte Beobachtungen, keine aktuellen Preise. iOS darf die Datei bei Platzmangel löschen.
public struct PriceSnapshotCache: Sendable {
    public let fileURL: URL

    public init(fileURL: URL) {
        self.fileURL = fileURL
    }

    /// Datei im Caches-Ordner des Geräts; nil, wenn es keinen gibt.
    public static func inCachesDirectory(fileName: String = "korblo-prices-v1.json") -> PriceSnapshotCache? {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            .map { PriceSnapshotCache(fileURL: $0.appendingPathComponent(fileName)) }
    }

    /// Speichert nur Daten aus der Quelle (`.live`); Demo- und schon gespeicherte Daten nicht.
    public func save(_ snapshot: PriceSnapshot) throws {
        guard snapshot.origin == .live else { return }
        let stored = PriceSnapshot(products: snapshot.products, loadedAt: snapshot.loadedAt,
                                   truncated: snapshot.truncated, origin: .cached)
        let data = try JSONEncoder().encode(stored)
        try FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(),
                                                withIntermediateDirectories: true)
        try data.write(to: fileURL, options: .atomic)
    }

    /// Gespeicherter Stand mit seinem Ladezeitpunkt; nil ohne Datei oder bei unlesbarem Inhalt.
    public func load() -> PriceSnapshot? {
        guard let data = try? Data(contentsOf: fileURL),
              let stored = try? JSONDecoder().decode(PriceSnapshot.self, from: data),
              !stored.products.isEmpty
        else { return nil }
        return PriceSnapshot(products: stored.products, loadedAt: stored.loadedAt,
                             truncated: stored.truncated, origin: .cached)
    }

    public func clear() {
        try? FileManager.default.removeItem(at: fileURL)
    }
}

/// Wann die App beim Zurückkehren in den Vordergrund neu lädt: nur, wenn die geladenen Daten älter als
/// `maxAge` sind (Standard 30 Minuten) oder noch nichts geladen ist. Ziehen zum Aktualisieren lädt immer.
public enum PriceRefreshPolicy {
    public static let maxAge: TimeInterval = 30 * 60

    public static func needsRefresh(loadedAt: Date?, now: Date = .now, maxAge: TimeInterval = maxAge) -> Bool {
        guard let loadedAt else { return true }
        return now.timeIntervalSince(loadedAt) >= maxAge
    }
}
