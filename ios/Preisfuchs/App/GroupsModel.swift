import Foundation
import Observation
import PreisfuchsData
import Supabase

/// Gruppen des Kontos für gemeinsame Körbe (Profil → „Gemeinsam einkaufen“, Blatt „Korb teilen“). Der Abgleich der
/// Körbe (`PriceListModel.syncBaskets`) lädt die Übersicht mit, damit Namen und Grenzen aktuell bleiben.
@MainActor
@Observable
final class GroupsModel {
    private let service: (any GroupServicing)?
    private(set) var overview = GroupOverview.empty
    /// Mindestens einmal geladen, seit das Konto angemeldet ist.
    private(set) var isLoaded = false

    init(service: (any GroupServicing)?) { self.service = service }

    /// Im Demo-Modus gibt es keine Gruppen.
    var isAvailable: Bool { service != nil }
    var households: [Household] { overview.households }

    func refresh() async throws {
        let next = try await requireService().overview()
        overview = next
        isLoaded = true
    }

    /// Nach dem Abmelden: nichts aus dem alten Konto stehen lassen.
    func reset() {
        overview = .empty
        isLoaded = false
    }

    func createGroup(name: String, displayName: String) async throws -> UUID {
        let id = try await requireService().createGroup(name: name, displayName: displayName)
        try? await refresh()
        return id
    }

    func createInvite(for householdID: UUID) async throws -> String {
        try await requireService().createInvite(householdID: householdID)
    }

    func preview(code: String) async throws -> InvitePreview? {
        try await requireService().previewInvite(code: code)
    }

    func join(code: String, displayName: String) async throws -> UUID {
        let id = try await requireService().join(code: code, displayName: displayName)
        try? await refresh()
        return id
    }

    /// Nach bestätigtem Beitritt bleibt die Gruppe auch bei einem Fehler beim Nachladen erreichbar.
    func rememberJoinedGroup(_ invite: InvitePreview) {
        guard overview.group(invite.householdID) == nil else { return }
        overview.households.append(Household(id: invite.householdID, name: invite.name, kind: invite.kind, emoji: invite.emoji))
    }

    func leave(_ householdID: UUID) async throws {
        try await requireService().leave(householdID: householdID)
        overview = GroupOverview(households: overview.households.filter { $0.id != householdID },
                                 members: overview.members, limits: overview.limits)
        try? await refresh()
    }

    func rename(in householdID: UUID, userID: UUID, to displayName: String) async throws {
        try await requireService().rename(householdID: householdID, userID: userID, displayName: displayName)
        try? await refresh()
    }

    /// Für Tests und die Vorschau ohne Server.
    func apply(_ overview: GroupOverview) {
        self.overview = overview
        isLoaded = true
    }

    private func requireService() throws -> any GroupServicing {
        guard let service else { throw GroupFailure.loginRequired }
        return service
    }
}

extension Error {
    /// Fehler eines Gruppen-Aufrufs als Meldung der App.
    var groupFailure: GroupFailure {
        if let failure = self as? GroupFailure { return failure }
        if let failure = self as? PostgrestError {
            return .failure(message: failure.message, code: failure.code, status: 0)
        }
        return self is URLError ? .network : .server
    }
}
