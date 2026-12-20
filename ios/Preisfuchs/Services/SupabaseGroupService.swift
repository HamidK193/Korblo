import Foundation
import PreisfuchsData
import Supabase

/// Gruppen (Haushalte, Einladungen) mit dem Token des angemeldeten Nutzers, wie Preisalarme über `GroupHTTP`.
struct SupabaseGroupService: GroupServicing {
    let client: SupabaseClient
    let config: AppConfig

    private var http: GroupHTTP {
        GroupHTTP(config: config, session: SupabaseUserRequests.session(client: client),
                  transport: SupabaseUserRequests.transport)
    }

    func overview() async throws -> GroupOverview { try await http.overview() }

    func createGroup(name: String, displayName: String) async throws -> UUID {
        try await http.createGroup(name: name, displayName: displayName)
    }

    func createInvite(householdID: UUID) async throws -> String { try await http.createInvite(householdID: householdID) }

    func previewInvite(code: String) async throws -> InvitePreview? { try await http.previewInvite(code: code) }

    func join(code: String, displayName: String) async throws -> UUID {
        try await http.join(code: code, displayName: displayName)
    }

    func leave(householdID: UUID) async throws { try await http.leave(householdID: householdID) }

    func rename(householdID: UUID, userID: UUID, displayName: String) async throws {
        try await http.rename(householdID: householdID, userID: userID, displayName: displayName)
    }
}
