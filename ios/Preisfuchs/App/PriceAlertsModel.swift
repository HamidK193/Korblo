import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain

/// Preisalarme des angemeldeten Kontos (Server, docs/PREISALARME.md). Kostenlos 3, mit Plus unbegrenzt.
/// Im Demo-Modus ohne Dienst; dann bleibt der alte Alarm auf dem Gerät (`PriceAlarmStore`).
@MainActor
@Observable
final class PriceAlertsModel {
    private let service: (any PriceAlertServicing)?
    private let push: PushRegistration?
    /// Alarme vom Server; sichtbar sind sie über `alerts` (ohne gerade gelöschte).
    private var stored: [PriceAlert] = []
    /// Gelöschte Alarme, solange „Rückgängig“ geht oder der Server noch löscht.
    private var hiddenIDs: Set<UUID> = []
    /// Zuletzt gelöschter Alarm, solange „Rückgängig“ geht (Festlegung 13.12.2026: ohne Rückfrage, etwa 5 s).
    private(set) var pendingRemoval: PriceAlert?
    @ObservationIgnored private var removalTask: Task<Void, Never>?
    /// Nur für Tests kürzer als die Zeit der „Rückgängig“-Leiste.
    @ObservationIgnored var undoDelayOverride: Duration?
    private(set) var hasLoaded = false
    private(set) var isLoading = false
    private(set) var isWorking = false
    private(set) var message: String?
    /// Nach `plus_required`: Hinweis mit Link zur Plus-Seite.
    private(set) var showsPlusLink = false
    /// Auf „Alarme“ angesehene Treffer: zählen nicht mehr für das Badge, bleiben dort aber markiert.
    private var seenIDs: Set<UUID> = []
    @ObservationIgnored private var accountID: UUID?

    init(service: (any PriceAlertServicing)?, push: PushRegistration? = nil) {
        self.service = service
        self.push = push
    }

    var isAvailable: Bool { service != nil }
    var alerts: [PriceAlert] { hiddenIDs.isEmpty ? stored : stored.filter { !hiddenIDs.contains($0.id) } }
    var unreadCount: Int { alerts.filter { $0.unread && !seenIDs.contains($0.id) }.count }
    var hasPausedAlerts: Bool { alerts.contains(where: \.paused) }

    /// Ein Alarm je Artikel und Konto.
    func alert(forItemID itemID: String) -> PriceAlert? {
        let key = PriceAlertDraft.normalizedItemID(itemID)
        return alerts.first { $0.itemID == key }
    }

    func clearMessage() {
        message = nil
        showsPlusLink = false
    }

    /// Nach An- oder Abmelden: Alarme des neuen Kontos laden oder alles leeren.
    func accountChanged(userID: UUID?) async {
        guard userID != accountID || !hasLoaded else { return }
        accountID = userID
        // Ein noch nicht endgültig gelöschter Alarm des alten Kontos bleibt bestehen.
        removalTask?.cancel()
        removalTask = nil
        pendingRemoval = nil
        hiddenIDs = []
        stored = []
        hasLoaded = false
        clearMessage()
        push?.accountChanged()
        guard userID != nil else { return }
        await load()
    }

    func load() async {
        guard let service, accountID != nil, !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            stored = try await service.loadAlerts()
            seenIDs = []
            hasLoaded = true
            if message == PriceAlertFailure.network.userMessage || message == PriceAlertFailure.server.userMessage {
                message = nil
            }
            if !alerts.isEmpty { await push?.refreshIfAuthorized() }
        } catch is CancellationError {
            return
        } catch {
            show(error)
        }
    }

    /// Ohne Wunschpreis meldet der Server Preise unter dem heutigen Bestpreis.
    @discardableResult
    func create(product: GroceryProduct, maxPriceText: String?) async -> Bool {
        guard let service, !isWorking else { return false }
        clearMessage()
        var maxPrice: Decimal?
        if let maxPriceText {
            guard let parsed = PriceAlertText.parseMaxPrice(maxPriceText) else {
                message = PriceAlertText.invalidMaxPrice
                return false
            }
            maxPrice = parsed
        }
        guard let draft = PriceAlertDraft(itemID: product.id,
                                          itemName: PriceAlertDraft.itemName(name: product.name, packageSize: product.packageSize),
                                          maxPrice: maxPrice) else {
            message = PriceAlertFailure.server.userMessage
            return false
        }
        isWorking = true
        defer { isWorking = false }
        do {
            try await service.createAlert(draft)
        } catch is CancellationError {
            return false
        } catch {
            show(error)
            return false
        }
        await reload()
        // Erst beim Anlegen nach Mitteilungen fragen, nie beim Start (docs/PREISALARME.md).
        await push?.alertCreated()
        return true
    }

    /// Gerätealarme einmal ins Konto übernehmen. Gibt die Artikel-IDs zurück, die jetzt im Konto liegen
    /// (angelegt oder schon vorhanden). Fehler werden still übersprungen; bei `plus_required` endet der
    /// Upload, die übrigen Gerätealarme bleiben auf dem Gerät.
    func importLocal(_ drafts: [PriceAlertDraft]) async -> Set<String> {
        guard let service, accountID != nil, !drafts.isEmpty else { return [] }
        var done: Set<String> = []
        upload: for draft in drafts {
            do {
                try await service.createAlert(draft)
                done.insert(draft.itemID)
            } catch PriceAlertFailure.duplicate {
                done.insert(draft.itemID)
            } catch PriceAlertFailure.plusRequired {
                break upload
            } catch is CancellationError {
                break upload
            } catch {
                continue upload
            }
        }
        if !done.isEmpty { await reload() }
        return done
    }

    /// `maxPriceText` nil: zurück zu „günstiger als heute“.
    @discardableResult
    func updateMaxPrice(_ alert: PriceAlert, maxPriceText: String?) async -> Bool {
        guard let service, !isWorking else { return false }
        clearMessage()
        var maxPrice: Decimal?
        if let maxPriceText {
            guard let parsed = PriceAlertText.parseMaxPrice(maxPriceText) else {
                message = PriceAlertText.invalidMaxPrice
                return false
            }
            maxPrice = parsed
        }
        isWorking = true
        defer { isWorking = false }
        do {
            try await service.updateMaxPrice(alertID: alert.id, maxPrice: maxPrice)
        } catch is CancellationError {
            return false
        } catch {
            show(error)
            return false
        }
        await reload()
        return true
    }

    /// Löschen ohne Rückfrage (Festlegung 13.12.2026 für alle Plattformen): Der Alarm verschwindet sofort,
    /// auf dem Server gelöscht wird er erst nach etwa 5 Sekunden. Bis dahin holt `undoDelete()` ihn zurück.
    /// Ein zweites Löschen macht das erste sofort endgültig.
    func deleteWithUndo(_ alert: PriceAlert) {
        guard service != nil else { return }
        clearMessage()
        if let previous = pendingRemoval, previous.id != alert.id {
            Task { await finishRemoval(previous) }
        }
        removalTask?.cancel()
        hiddenIDs.insert(alert.id)
        pendingRemoval = alert
        let delay = undoDelayOverride ?? UndoOffer.duration
        removalTask = Task { [weak self] in
            do { try await Task.sleep(for: delay) } catch { return }
            guard let self, self.pendingRemoval?.id == alert.id else { return }
            self.pendingRemoval = nil
            self.removalTask = nil
            await self.finishRemoval(alert)
        }
    }

    /// „Rückgängig“: Der zuletzt gelöschte Alarm erscheint wieder; auf dem Server ist er noch da.
    func undoDelete() {
        guard let alert = pendingRemoval else { return }
        removalTask?.cancel()
        removalTask = nil
        pendingRemoval = nil
        hiddenIDs.remove(alert.id)
    }

    /// Löscht endgültig auf dem Server; misslingt das, erscheint der Alarm wieder mit einer Meldung.
    private func finishRemoval(_ alert: PriceAlert) async {
        guard let service else { return }
        do {
            try await service.deleteAlert(id: alert.id)
            stored.removeAll { $0.id == alert.id }
        } catch {
            show(error)
        }
        hiddenIDs.remove(alert.id)
    }

    /// Beim Öffnen von „Alarme“: neue Treffer als gesehen markieren. Die Markierung „Neu“ bleibt auf
    /// diesem Bildschirm sichtbar, bis er das nächste Mal lädt; das Badge verschwindet sofort.
    func markUnreadAsSeen() async {
        guard let service else { return }
        let unread = alerts.filter { $0.unread && !seenIDs.contains($0.id) }
        guard !unread.isEmpty else { return }
        do {
            try await service.markSeen(unread)
            seenIDs.formUnion(unread.map(\.id))
        } catch {
            // Nicht schlimm: Die Treffer bleiben ungelesen und werden beim nächsten Öffnen erneut gesendet.
        }
    }

    private func reload() async {
        guard let service else { return }
        do {
            stored = try await service.loadAlerts()
            seenIDs = []
            hasLoaded = true
        } catch {
            // Die Änderung ist gespeichert; die Liste lädt beim nächsten Öffnen neu.
        }
    }

    private func show(_ error: any Error) {
        let failure = error as? PriceAlertFailure ?? (error is URLError ? .network : .server)
        message = failure.userMessage
        showsPlusLink = failure.showsPlusLink
    }
}
