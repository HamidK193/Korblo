import Observation
import PreisfuchsData
import SwiftUI
import UIKit

/// Markt-Logos nur aus der Datenbank (Tabelle chain_logos; Betreiberentscheidung 12.12.2026): Die App bringt
/// keine Logos mit, ein neues Logo braucht keine neue App-Version. Geladene Logos liegen auf dem Gerät und
/// erscheinen beim nächsten Start sofort; danach erneuert die Datenbank die Liste einmal je Start.
/// Ohne Logo oder ohne Netz zeigt `StoreBadge` das Kürzel in Kettenfarbe.
@MainActor
@Observable
final class ChainLogoCatalog {
    static let shared = ChainLogoCatalog()

    private(set) var images: [String: Image] = [:]
    @ObservationIgnored private var storedRead = false
    @ObservationIgnored private var refreshed = false
    @ObservationIgnored private var loading = false
    @ObservationIgnored private var lastAttempt: Date?

    /// Auf dem Gerät gespeicherte Logos: Kennung der Kette → Adresse, von der die Datei stammt.
    private static let storeKey = "korblo.chainLogos.v1"
    /// Größte Kachel 44 pt bei dreifacher Auflösung, mit etwas Reserve.
    private static let maxPixels: CGFloat = 176
    private static let maxBytes = 600_000

    func image(forChain id: String) -> Image? { images[id] }

    func load() async {
        readStored()
        guard !refreshed, !loading, let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else { return }
        // Ohne Netz oder ohne Tabelle höchstens einmal je Minute neu fragen.
        if let lastAttempt, Date().timeIntervalSince(lastAttempt) < 60 { return }
        loading = true
        lastAttempt = Date()
        defer { loading = false }
        guard let list = try? await ArticleSearchService(config: config).chainLogos() else { return }
        refreshed = true

        var stored = Self.storedList()
        for id in Array(stored.keys) where list[id] == nil {
            stored[id] = nil
            images[id] = nil
            try? FileManager.default.removeItem(at: Self.file(for: id))
        }
        for (id, url) in list where stored[id] != url.absoluteString || images[id] == nil {
            guard let (data, response) = try? await URLSession.shared.data(from: url),
                  (response as? HTTPURLResponse)?.statusCode == 200,
                  let image = Self.prepared(data)
            else { continue }
            try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
            try? data.write(to: Self.file(for: id), options: .atomic)
            stored[id] = url.absoluteString
            images[id] = Image(uiImage: image)
        }
        UserDefaults.standard.set(stored, forKey: Self.storeKey)
    }

    /// Zuletzt geladene Logos vom Gerät, einmal je Start.
    private func readStored() {
        guard !storedRead else { return }
        storedRead = true
        for id in Self.storedList().keys {
            guard let data = try? Data(contentsOf: Self.file(for: id)), let image = Self.prepared(data) else { continue }
            images[id] = Image(uiImage: image)
        }
    }

    private static func storedList() -> [String: String] {
        UserDefaults.standard.dictionary(forKey: storeKey) as? [String: String] ?? [:]
    }

    private static var folder: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("chain-logos", isDirectory: true)
    }

    /// Die Kennung stammt aus `Chains` (Kleinbuchstaben und Unterstrich), taugt also als Dateiname.
    private static func file(for id: String) -> URL {
        folder.appendingPathComponent(id, isDirectory: false)
    }

    /// Bild aus den geladenen Daten, auf Kachelgröße verkleinert; nil bei zu großen oder unlesbaren Daten.
    private static func prepared(_ data: Data) -> UIImage? {
        guard data.count <= maxBytes, let image = UIImage(data: data) else { return nil }
        let width = image.size.width * image.scale
        let height = image.size.height * image.scale
        let longest = max(width, height)
        guard longest > 0 else { return nil }
        guard longest > maxPixels else { return image }
        let factor = maxPixels / longest
        let size = CGSize(width: (width * factor).rounded(), height: (height * factor).rounded())
        let format = UIGraphicsImageRendererFormat.preferred()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
    }
}
