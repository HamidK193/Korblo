import Foundation
import Observation
import SwiftUI
import UIKit

/// Lädt die Bilder der Startseiten-Karten vorab (docs/APP_ABGLEICH.md „Start: nur Karten mit Bild“): Eine Karte
/// erscheint erst, wenn ihr Bild geladen ist; lädt es nicht, bleibt sie weg. Geladene Bilder landen im
/// `ProductImageCache`, die Karte zeigt sie dann ohne zweites Laden. Gilt nur für diesen Start der App.
@MainActor
@Observable
final class HomeImageGate {
    static let shared = HomeImageGate()

    private enum State { case loading, loaded, failed }
    private var states: [URL: State] = [:]

    /// Bild geladen: Die Karte darf erscheinen.
    func isLoaded(_ url: URL?) -> Bool {
        guard let url else { return false }
        return states[url] == .loaded
    }

    /// Startet das Laden für noch unbekannte Adressen; bereits geladene oder gescheiterte bleiben, wie sie sind.
    func prepare(_ urls: [URL]) {
        for url in urls where states[url] == nil {
            states[url] = .loading
            Task { await load(url) }
        }
    }

    private func load(_ url: URL) async {
        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 200
            guard (200..<300).contains(status), let image = UIImage(data: data) else {
                states[url] = .failed
                return
            }
            ProductImageCache.shared.insert(Image(uiImage: image), for: url)
            states[url] = .loaded
        } catch {
            // Kein Netz oder Abbruch: beim nächsten Start der Startseite neu versuchen.
            states[url] = nil
        }
    }
}
