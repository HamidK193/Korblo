@preconcurrency import CoreLocation
import SwiftUI

/// Ergebnis von „Meinen Standort verwenden“.
enum ApproximateLocationResult: Equatable, Sendable {
    case postalCode(String)
    /// Freigabe abgelehnt oder in den Einstellungen gesperrt.
    case denied
    /// Kein Standort oder keine deutsche Postleitzahl ermittelbar.
    case unavailable
}

/// Fragt den ungefähren Standort einmal ab (Betreiberentscheidung 10.12.2026: Standort nur ungefähr) und lässt
/// ihn von Apples Ortsdienst in eine Postleitzahl umrechnen. Nichts läuft dauerhaft oder im Hintergrund, und
/// außer der Postleitzahl bleibt nichts.
@MainActor
final class ApproximateLocator: NSObject, @preconcurrency CLLocationManagerDelegate {
    /// Erst beim ersten Tipp angelegt, nicht schon mit der Seite.
    private lazy var manager = CLLocationManager()
    private var authorizationWaiter: CheckedContinuation<Void, Never>?
    private var locationWaiter: CheckedContinuation<CLLocation?, Never>?

    /// Längste Wartezeit auf einen Standort; das System meldet sich in der Regel nach wenigen Sekunden.
    private static let timeout: Duration = .seconds(20)

    func postalCode() async -> ApproximateLocationResult {
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyReduced
        // Gefragt wird nur, solange noch nichts entschieden ist; nach einem Nein fragt die App nicht erneut.
        if manager.authorizationStatus == .notDetermined {
            await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
                authorizationWaiter = continuation
                manager.requestWhenInUseAuthorization()
            }
        }
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: break
        default: return .denied
        }
        let watchdog = Task { [weak self] in
            try? await Task.sleep(for: Self.timeout)
            if !Task.isCancelled { self?.finish(nil) }
        }
        let location = await withCheckedContinuation { (continuation: CheckedContinuation<CLLocation?, Never>) in
            locationWaiter = continuation
            manager.requestLocation()
        }
        watchdog.cancel()
        guard let coordinate = location?.coordinate,
              let code = await PostalCodeGeocoder.postalCode(latitude: coordinate.latitude,
                                                             longitude: coordinate.longitude)
        else { return .unavailable }
        return .postalCode(code)
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        // Der erste Aufruf kommt gleich nach dem Anlegen und heißt noch „nicht entschieden“.
        guard manager.authorizationStatus != .notDetermined else { return }
        authorizationWaiter?.resume()
        authorizationWaiter = nil
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        finish(locations.last)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {
        finish(nil)
    }

    private func finish(_ location: CLLocation?) {
        locationWaiter?.resume(returning: location)
        locationWaiter = nil
    }
}

/// Knopf „Meinen Standort verwenden“ für Standort-Blatt und Einführung (wie „Meinen Standort verwenden“ der
/// Website und „Ungefähren Standort verwenden“ der Android-App). Trägt die ermittelte Postleitzahl ins Feld
/// ein; ohne Freigabe oder Ergebnis steht ein kurzer Hinweis darunter, die Eingabe bleibt der Weg.
struct UseMyLocationButton: View {
    @Binding var postalCode: String
    @State private var locator = ApproximateLocator()
    @State private var isLocating = false
    @State private var message: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Button {
                Task { await locate() }
            } label: {
                HStack(spacing: Metrics.Space.two) {
                    if isLocating {
                        ProgressView()
                    } else {
                        Image(systemName: "location.fill")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(AppColors.accent)
                            .accessibilityHidden(true)
                    }
                    Text(isLocating ? "Standort wird ermittelt …" : "Meinen Standort verwenden")
                }
            }
            .buttonStyle(.korbloSecondary)
            .disabled(isLocating)
            .accessibilityIdentifier("location.useMine")
            Text(message ?? LocationTexts.approximate)
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(message == nil ? AppColors.inkSecondary : AppColors.warning)
                .padding(.horizontal, Metrics.Space.one)
                .accessibilityIdentifier("location.useMine.note")
        }
    }

    private func locate() async {
        guard !isLocating else { return }
        isLocating = true
        message = nil
        let result = await locator.postalCode()
        isLocating = false
        if case let .postalCode(code) = result { postalCode = code }
        message = LocationTexts.message(for: result)
    }
}
