import Foundation
import PreisfuchsData
import UIKit
import UserNotifications

/// Vorbereitet (docs/PREISALARME.md, „Push“): APNs-Gerätetoken an `register_push_token` mit `apns`.
/// Fragt erst nach dem ersten angelegten Preisalarm nach Mitteilungen, nie beim Start.
/// Solange die App ohne `aps-environment`-Berechtigung gebaut wird, liefert iOS keinen Token
/// (`didFail`), und hier passiert nichts weiter. Der Versand über APNs ist auf dem Server noch nicht gebaut.
@MainActor
final class PushRegistration {
    static let shared = PushRegistration()
    static let platform = "apns"

    private var service: (any PriceAlertServicing)?
    private var deviceToken: String?
    /// Zuletzt beim angemeldeten Konto hinterlegter Token; nach Kontowechsel neu senden.
    private var sentToken: String?

    func configure(service: (any PriceAlertServicing)?) {
        self.service = service
    }

    /// Nach dem Anlegen eines Alarms: einmal um Erlaubnis fragen, danach beim System anmelden.
    func alertCreated() async {
        guard service != nil else { return }
        let center = UNUserNotificationCenter.current()
        let status = await center.notificationSettings().authorizationStatus
        switch status {
        case .notDetermined:
            let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if granted { registerWithAPNs() }
        case .authorized, .provisional:
            registerWithAPNs()
        default:
            break
        }
    }

    /// Beim Laden vorhandener Alarme: nur anmelden, wenn Mitteilungen schon erlaubt sind (keine Frage).
    func refreshIfAuthorized() async {
        guard service != nil else { return }
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        guard status == .authorized || status == .provisional else { return }
        if deviceToken == nil {
            registerWithAPNs()
        } else {
            await sendToken()
        }
    }

    func accountChanged() {
        sentToken = nil
    }

    func didRegister(deviceToken data: Data) {
        deviceToken = PriceAlertHTTP.hexToken(data)
        Task { await sendToken() }
    }

    /// Z. B. ohne Push-Berechtigung im Build oder im Simulator: kein Token, kein Fehler für Nutzer.
    func didFail(_ error: any Error) {
        deviceToken = nil
    }

    private func registerWithAPNs() {
        UIApplication.shared.registerForRemoteNotifications()
    }

    private func sendToken() async {
        guard let service, let token = deviceToken, token != sentToken else { return }
        do {
            try await service.registerPushToken(token, platform: Self.platform)
            sentToken = token
        } catch {
            // Ohne Anmeldung oder Netz: beim nächsten Laden der Alarme erneut.
        }
    }
}

/// Nimmt den APNs-Token vom System entgegen (SwiftUI-App ohne eigenes AppDelegate sonst).
final class KorbloAppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushRegistration.shared.didRegister(deviceToken: deviceToken)
    }

    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: any Error) {
        PushRegistration.shared.didFail(error)
    }
}
