import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

@Suite("Preisalarme im App-Modell")
@MainActor
struct PriceAlertsModelTests {
    @Test("Ohne Dienst (Demo) nicht verfügbar, ohne Anmeldung wird nichts geladen")
    func unavailable() async {
        let demo = PriceAlertsModel(service: nil)
        #expect(!demo.isAvailable)
        let service = AlertTestService()
        let model = PriceAlertsModel(service: service)
        await model.accountChanged(userID: nil)
        #expect(model.alerts.isEmpty)
        #expect(await service.loads == 0)
    }

    @Test("Anlegen: Artikel-ID klein, Name mit Größe, ungültiger Wunschpreis wird nicht gesendet")
    func create() async {
        let service = AlertTestService()
        let model = PriceAlertsModel(service: service)
        await model.accountChanged(userID: UUID())
        let product = alertProduct()

        #expect(await !model.create(product: product, maxPriceText: "1,999"))
        #expect(model.message == PriceAlertText.invalidMaxPrice)
        #expect(await service.drafts.isEmpty)

        #expect(await model.create(product: product, maxPriceText: nil))
        let drafts = await service.drafts
        #expect(drafts.first?.itemID == "6f1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8")
        #expect(drafts.first?.itemName == "Butter 250 g")
        #expect(drafts.first?.maxPrice == nil)
        #expect(model.alert(forItemID: product.id) != nil)
        #expect(model.message == nil)
    }

    @Test("plus_required zeigt den Text und den Link zu Plus")
    func plusRequired() async {
        let service = AlertTestService(createFailure: .plusRequired)
        let model = PriceAlertsModel(service: service)
        await model.accountChanged(userID: UUID())
        #expect(await !model.create(product: alertProduct(), maxPriceText: "1,49"))
        #expect(model.message == "Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.")
        #expect(model.showsPlusLink)
        model.clearMessage()
        #expect(!model.showsPlusLink)
    }

    @Test("Ungelesene Treffer: Badge zählt bis zum Ansehen, Abmelden leert alles")
    func unreadAndSignOut() async {
        let unread = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g", baselinePrice: 2,
                                matchPrice: Decimal(string: "1.59"), matchRetailer: "Lidl",
                                matchObservedAt: Date(), matchedAt: Date(), unread: true)
        let service = AlertTestService(alerts: [unread])
        let model = PriceAlertsModel(service: service)
        await model.accountChanged(userID: UUID())
        #expect(model.unreadCount == 1)
        await model.markUnreadAsSeen()
        #expect(model.unreadCount == 0)
        #expect(await service.seen == [unread.id])
        // Auf dem Bildschirm bleibt „Neu“ sichtbar, bis neu geladen wird.
        #expect(model.alerts.first?.unread == true)

        await model.accountChanged(userID: nil)
        #expect(model.alerts.isEmpty)
        #expect(model.unreadCount == 0)
    }

    @Test("Gerätealarme hochladen: Duplikat zählt als übernommen, plus_required beendet den Upload")
    func importLocal() async throws {
        let service = AlertTestService(failures: ["b_type": .duplicate, "c_type": .plusRequired, "x_type": .network])
        let model = PriceAlertsModel(service: service)
        await model.accountChanged(userID: UUID())
        let drafts = try ["a_type", "x_type", "b_type", "c_type", "d_type"].map { id in
            try #require(PriceAlertDraft(itemID: id, itemName: "Artikel", maxPrice: Decimal(string: "1.49")))
        }
        let done = await model.importLocal(drafts)
        #expect(done == ["a_type", "b_type"])
        // d_type kommt nach plus_required nicht mehr dran und bleibt auf dem Gerät.
        #expect(await service.drafts.map(\.itemID) == ["a_type"])
        #expect(model.alert(forItemID: "a_type") != nil)
        #expect(model.message == nil)
    }

    @Test("Server-Treffer wird zur Beobachtung für das Badge")
    func matchObservation() throws {
        let observedAt = Date(timeIntervalSince1970: 1_765_000_000)
        let alert = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g", baselinePrice: 2,
                               matchPrice: Decimal(string: "1.59"), matchRetailer: "Lidl", matchObservedAt: observedAt)
        let observation = try #require(PriceListModel.observation(forMatchOf: alert))
        #expect(observation.price == Decimal(string: "1.59"))
        #expect(observation.observedAt == observedAt)
        #expect(observation.retailer == "Lidl")
        #expect(PriceListModel.observation(forMatchOf: PriceAlert(id: UUID(), itemID: "x", itemName: "X")) == nil)
    }

    @Test("Löschen ohne Rückfrage: sofort weg, auf dem Server erst nach Ablauf von „Rückgängig“")
    func deleteAfterUndoWindow() async throws {
        let alert = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g", maxPrice: Decimal(string: "1.49"))
        let service = AlertTestService(alerts: [alert])
        let model = PriceAlertsModel(service: service)
        model.undoDelayOverride = .milliseconds(100)
        await model.accountChanged(userID: UUID())
        model.deleteWithUndo(alert)
        #expect(model.alerts.isEmpty)
        #expect(model.alert(forItemID: "butter_250") == nil)
        #expect(model.pendingRemoval?.id == alert.id)
        #expect(await service.deleted.isEmpty)
        try await waitUntil { await service.deleted == [alert.id] }
        #expect(model.pendingRemoval == nil)
        #expect(model.alerts.isEmpty)
    }

    @Test("„Rückgängig“ holt den Alarm zurück, auf dem Server wird nichts gelöscht")
    func undoKeepsAlert() async throws {
        let alert = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g")
        let service = AlertTestService(alerts: [alert])
        let model = PriceAlertsModel(service: service)
        model.undoDelayOverride = .milliseconds(100)
        await model.accountChanged(userID: UUID())
        model.deleteWithUndo(alert)
        model.undoDelete()
        #expect(model.alerts.map(\.id) == [alert.id])
        #expect(model.pendingRemoval == nil)
        try await Task.sleep(for: .milliseconds(300))
        #expect(await service.deleted.isEmpty)
        #expect(model.alerts.map(\.id) == [alert.id])
    }

    @Test("Ein zweites Löschen macht das erste sofort endgültig; „Rückgängig“ gilt nur für das zweite")
    func secondDeleteCommitsFirst() async throws {
        let first = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g")
        let second = PriceAlert(id: UUID(), itemID: "milk_1l", itemName: "Milch 1 l")
        let service = AlertTestService(alerts: [first, second])
        let model = PriceAlertsModel(service: service)
        model.undoDelayOverride = .seconds(30)
        await model.accountChanged(userID: UUID())
        model.deleteWithUndo(first)
        model.deleteWithUndo(second)
        #expect(model.pendingRemoval?.id == second.id)
        try await waitUntil { await service.deleted == [first.id] }
        model.undoDelete()
        #expect(model.alerts.map(\.id) == [second.id])
        #expect(await service.deleted == [first.id])
    }

    @Test("Misslingt das Löschen auf dem Server, erscheint der Alarm wieder mit Meldung")
    func failedDeleteShowsAlertAgain() async throws {
        let alert = PriceAlert(id: UUID(), itemID: "butter_250", itemName: "Butter 250 g")
        let service = AlertTestService(alerts: [alert], deleteFailure: .network)
        let model = PriceAlertsModel(service: service)
        model.undoDelayOverride = .milliseconds(50)
        await model.accountChanged(userID: UUID())
        model.deleteWithUndo(alert)
        try await waitUntil { model.message != nil }
        #expect(model.alerts.map(\.id) == [alert.id])
        #expect(model.message == PriceAlertFailure.network.userMessage)
    }

    /// Wartet höchstens zwei Sekunden, bis `condition` gilt.
    private func waitUntil(_ condition: () async -> Bool) async throws {
        for _ in 0..<100 {
            if await condition() { return }
            try await Task.sleep(for: .milliseconds(20))
        }
        Issue.record("Bedingung nicht erfüllt")
    }
}

private func alertProduct() -> GroceryProduct {
    GroceryProduct(id: "6F1D2C3B-4A5E-4F60-8172-93A4B5C6D7E8", name: "Butter", category: "Milchprodukte",
                   packageSize: "250 g", symbolName: "basket", prices: [])
}

private actor AlertTestService: PriceAlertServicing {
    private var stored: [PriceAlert]
    private let createFailure: PriceAlertFailure?
    private let failures: [String: PriceAlertFailure]
    private let deleteFailure: PriceAlertFailure?
    private(set) var loads = 0
    private(set) var drafts: [PriceAlertDraft] = []
    private(set) var seen: [UUID] = []
    private(set) var deleted: [UUID] = []

    init(alerts: [PriceAlert] = [], createFailure: PriceAlertFailure? = nil,
         failures: [String: PriceAlertFailure] = [:], deleteFailure: PriceAlertFailure? = nil) {
        stored = alerts
        self.createFailure = createFailure
        self.failures = failures
        self.deleteFailure = deleteFailure
    }

    func loadAlerts() async throws -> [PriceAlert] {
        loads += 1
        return stored
    }

    func createAlert(_ draft: PriceAlertDraft) async throws {
        if let createFailure { throw createFailure }
        if let failure = failures[draft.itemID] { throw failure }
        drafts.append(draft)
        stored.append(PriceAlert(id: UUID(), itemID: draft.itemID, itemName: draft.itemName,
                                 maxPrice: draft.maxPrice, baselinePrice: draft.maxPrice == nil ? 2 : nil))
    }

    func updateMaxPrice(alertID: UUID, maxPrice: Decimal?) async throws {}

    func markSeen(_ alerts: [PriceAlert]) async throws {
        seen.append(contentsOf: alerts.map(\.id))
    }

    func deleteAlert(id: UUID) async throws {
        if let deleteFailure { throw deleteFailure }
        deleted.append(id)
        stored.removeAll { $0.id == id }
    }

    func registerPushToken(_ token: String, platform: String) async throws {}
}
