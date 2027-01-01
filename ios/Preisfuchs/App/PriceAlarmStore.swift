import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain
import UserNotifications

/// Device-local alarms. Demo and public observations use separate storage keys.
@MainActor
@Observable
final class PriceAlarmStore {
    private let defaults: UserDefaults
    private let storageKey: String
    private let notificationKey: String
    private var delivered: [String: String]
    private var sending: Set<String> = []
    private var pendingNotifications: [String: NotificationCandidate] = [:]
    private var revisions: [String: UUID] = [:]
    private let notificationDelegate = PriceAlarmNotificationDelegate()
    private(set) var alarms: [String: PriceAlarm] = [:]
    private(set) var matches: [String: PriceObservation] = [:]
    private(set) var message: String?

    private var language: AppLanguage {
        guard LanguagePreference.isPreviewEnabled else { return .de }
        let preference = defaults.string(forKey: LanguagePreference.storageKey).flatMap(LanguagePreference.init(rawValue:))
        return (preference ?? .system).resolve()
    }

    init(defaults: UserDefaults, namespace: String) {
        self.defaults = defaults
        storageKey = "korbwert.priceAlarms.\(namespace)"
        notificationKey = "korbwert.priceAlarms.delivered.\(namespace)"
        delivered = defaults.dictionary(forKey: notificationKey) as? [String: String] ?? [:]
        if let data = defaults.data(forKey: storageKey) {
            do {
                let saved = try JSONDecoder().decode([PriceAlarm].self, from: data)
                alarms = Dictionary(saved.map { ($0.productID, $0) }, uniquingKeysWith: { _, last in last })
            } catch {
                message = "Gespeicherte Preisalarme konnten nicht gelesen werden."
            }
        }
        UNUserNotificationCenter.current().delegate = notificationDelegate
    }

    @discardableResult
    func save(productID: String, target: String) -> Bool {
        guard let price = PriceAlarm.parseTarget(target),
              let alarm = PriceAlarm(productID: productID, targetPrice: price,
                                     notificationsEnabled: alarms[productID]?.notificationsEnabled ?? false)
        else {
            message = "Bitte gib einen Zielpreis größer als 0 und kleiner als 200 Euro ein (höchstens zwei Nachkommastellen)."
            return false
        }
        var updated = alarms
        updated[productID] = alarm
        guard persist(updated) else { return false }
        alarms = updated
        revisions[productID] = UUID()
        return true
    }

    func remove(productID: String) {
        var updated = alarms
        updated.removeValue(forKey: productID)
        guard persist(updated) else { return }
        alarms = updated
        revisions[productID] = UUID()
        matches.removeValue(forKey: productID)
        pendingNotifications.removeValue(forKey: productID)
        delivered.removeValue(forKey: productID)
        defaults.set(delivered, forKey: notificationKey)
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [notificationID(productID)])
    }

    /// „Rückgängig“ nach dem Löschen: Zielpreis und Mitteilungs-Einstellung kommen zurück.
    func restore(_ alarm: PriceAlarm) {
        guard alarms[alarm.productID] == nil else { return }
        var updated = alarms
        updated[alarm.productID] = alarm
        guard persist(updated) else { return }
        alarms = updated
        revisions[alarm.productID] = UUID()
    }

    /// Called only by the explicit notifications toggle, never by app startup.
    func enableNotifications(productID: String) async {
        guard let original = alarms[productID] else { return }
        let revision = revisions[productID]
        do {
            let allowed = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            guard let current = alarms[productID], current == original,
                  revisions[productID] == revision else { return }
            guard allowed else {
                message = "Mitteilungen sind nicht erlaubt. Der Preisalarm bleibt als Hinweis in der App aktiv."
                return
            }
            guard let updatedAlarm = PriceAlarm(productID: productID, targetPrice: current.targetPrice, notificationsEnabled: true) else { return }
            var updated = alarms
            updated[productID] = updatedAlarm
            if persist(updated) {
                alarms = updated
                revisions[productID] = UUID()
            }
        } catch {
            message = "Mitteilungen konnten nicht aktiviert werden. Der Hinweis in der App bleibt aktiv."
        }
    }

    func disableNotifications(productID: String) {
        guard let current = alarms[productID],
              let alarm = PriceAlarm(productID: productID, targetPrice: current.targetPrice, notificationsEnabled: false) else { return }
        var updated = alarms
        updated[productID] = alarm
        if persist(updated) {
            alarms = updated
            revisions[productID] = UUID()
        }
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [notificationID(productID)])
    }

    func check(products: [GroceryProduct], now: Date = .now) {
        var found: [String: PriceObservation] = [:]
        for product in products {
            guard let alarm = alarms[product.id], let observation = alarm.match(in: product, now: now) else { continue }
            found[product.id] = observation
            if alarm.notificationsEnabled { notify(product: product, alarm: alarm, observation: observation) }
        }
        matches = found
    }

    /// Treffer von Preisalarmen im Konto (Server, docs/PREISALARME.md) über denselben Weg wie Gerätealarme:
    /// eine lokale Mitteilung je neuem Treffer, nur wenn Mitteilungen schon erlaubt sind (gefragt wird beim
    /// Anlegen des ersten Alarms, nie hier). Wie bei Gerätealarmen nur, während die App läuft.
    func notifyServerMatches(_ alerts: [PriceAlert]) {
        let candidates = alerts.filter { $0.unread && $0.matchPrice != nil }
        guard !candidates.isEmpty else { return }
        Task {
            let center = UNUserNotificationCenter.current()
            let settings = await center.notificationSettings()
            guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else { return }
            for alert in candidates {
                guard let price = alert.matchPrice else { continue }
                let key = "server.\(alert.id.uuidString.lowercased())"
                let signature = "\(price):\(alert.matchedAt?.timeIntervalSince1970 ?? 0)"
                guard delivered[key] != signature else { continue }
                let language = language
                let content = UNMutableNotificationContent()
                content.title = language.text("Preisalarm")
                let amount = language.alarmPriceAt(PriceAlertText.euro(price), retailer: alert.matchRetailer)
                var body = "\(alert.itemName): \(amount)"
                if let observedAt = alert.matchObservedAt {
                    body = language.text("%@, beobachtet am %@", fallback: "%@, beobachtet am %@", body,
                                         PriceFormatting.date(observedAt))
                }
                content.body = body + ". " + language.text("Preise sind Beobachtungen, keine Garantie.")
                content.sound = .default
                do {
                    try await center.add(UNNotificationRequest(identifier: "\(storageKey).\(key)", content: content, trigger: nil))
                    delivered[key] = signature
                    defaults.set(delivered, forKey: notificationKey)
                } catch {
                    message = "Die Mitteilung konnte nicht zugestellt werden. Der Treffer steht im Profil unter „Mitteilungen“."
                }
            }
        }
    }

    private func persist(_ updated: [String: PriceAlarm]) -> Bool {
        do {
            defaults.set(try JSONEncoder().encode(updated.values.sorted { $0.productID < $1.productID }), forKey: storageKey)
            message = nil
            return true
        } catch {
            message = "Der Preisalarm konnte nicht gespeichert werden. Bitte versuche es erneut."
            return false
        }
    }

    private func notificationID(_ productID: String) -> String { "\(storageKey).\(productID)" }

    private func notify(product: GroceryProduct, alarm: PriceAlarm, observation: PriceObservation) {
        let signature = "\(alarm.targetPrice):\(observation.id)"
        guard delivered[product.id] != signature else { return }
        if sending.contains(product.id) {
            pendingNotifications[product.id] = NotificationCandidate(product: product, alarm: alarm, observation: observation)
            return
        }
        let revision = revisions[product.id]
        sending.insert(product.id)
        Task {
            defer {
                sending.remove(product.id)
                if let pending = pendingNotifications.removeValue(forKey: product.id),
                   alarms[product.id] == pending.alarm, matches[product.id] == pending.observation {
                    notify(product: pending.product, alarm: pending.alarm, observation: pending.observation)
                }
            }
            let center = UNUserNotificationCenter.current()
            let settings = await center.notificationSettings()
            guard alarms[product.id] == alarm,
                  revisions[product.id] == revision,
                  matches[product.id] == observation,
                  settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional,
                  alarm.match(in: product) != nil else { return }
            let content = UNMutableNotificationContent()
            let language = language
            content.title = language.text("Zielpreis beobachtet")
            let amount = language.alarmPriceAt(PriceFormatting.euro(observation.price), retailer: observation.marketName)
            content.body = language.text("%@, beobachtet am %@.", fallback: "%@, beobachtet am %@.",
                                         "\(product.name): \(amount)", PriceFormatting.date(observation.observedAt))
            content.sound = .default
            do {
                try await center.add(UNNotificationRequest(identifier: notificationID(product.id), content: content, trigger: nil))
                // Do not restore metadata for an alarm removed while adding the request.
                guard alarms[product.id] == alarm, revisions[product.id] == revision,
                      matches[product.id] == observation else {
                    center.removeDeliveredNotifications(withIdentifiers: [notificationID(product.id)])
                    return
                }
                delivered[product.id] = signature
                defaults.set(delivered, forKey: notificationKey)
            } catch {
                message = "Die Mitteilung konnte nicht zugestellt werden. Der Hinweis in der App bleibt aktiv."
            }
        }
    }
}

private struct NotificationCandidate {
    let product: GroceryProduct
    let alarm: PriceAlarm
    let observation: PriceObservation
}

/// Alarms are checked while the app is active, so present explicitly in foreground.
@MainActor
private final class PriceAlarmNotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }
}
