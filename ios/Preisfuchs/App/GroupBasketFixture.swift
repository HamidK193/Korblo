#if DEBUG
import Foundation
import PreisfuchsData

/// Ein Konto nur für den Simulator-Test. Der Dienst arbeitet im Speicher und erreicht keinen Server.
actor GroupBasketFixture: AuthClient, BasketSyncing, GroupServicing {
    private static let personal = UUID()
    private static let sharedHome = Household(id: UUID(), name: "Wohngemeinschaft", kind: "wg")
    private static let family = Household(id: UUID(), name: "Familie")
    private static let user = AuthUser(id: UUID(), email: "simulator@example.org")
    private var baskets: [AccountBasket]

    init() {
        baskets = [
            AccountBasket(id: UUID(), householdID: Self.personal, name: "Eigene"),
            AccountBasket(id: UUID(), householdID: Self.sharedHome.id, name: "Wochenkorb"),
        ]
    }

    nonisolated func authStateStream() -> AsyncStream<AccountSessionState> {
        AsyncStream { stream in
            stream.yield(.signedIn(Self.user))
            stream.finish()
        }
    }

    func sendEmailCode(to email: String) async throws { throw AuthFailure.network }
    func signInWithPassword(email: String, password: String) async throws -> AuthUser { throw AuthFailure.network }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { Self.user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser { Self.user }
    func signInWithBrowser(
        _ provider: SocialProvider, launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser { Self.user }
    func signOut() async throws {}
    func deleteAccount() async throws { throw AuthFailure.network }

    func personalHousehold(email: String?) async throws -> UUID { Self.personal }
    func lists() async throws -> [AccountBasket] { baskets }
    func limitedGroups() async throws -> [UUID: UUID] { [:] }

    func create(_ id: UUID, household: UUID, name: String) async throws {
        if !baskets.contains(where: { $0.id == id }) {
            baskets.append(AccountBasket(id: id, householdID: household, name: name))
        }
    }

    func rename(_ id: UUID, name: String) async throws {
        guard let index = baskets.firstIndex(where: { $0.id == id }) else { throw GroupFailure.server }
        baskets[index] = AccountBasket(id: id, householdID: baskets[index].householdID, name: name)
    }

    func delete(_ id: UUID, household: UUID) async throws { baskets.removeAll { $0.id == id && $0.householdID == household } }
    func move(_ id: UUID, to household: UUID) async throws { throw GroupFailure.server }
    func items(_ id: UUID) async throws -> RemoteBasketItems { RemoteBasketItems(lines: [:]) }
    func push(_ id: UUID, from remote: [String: BasketLine], to merged: [String: BasketLine]) async throws {}

    func overview() async throws -> GroupOverview {
        let groups = [Self.sharedHome, Self.family]
        return GroupOverview(households: groups, members: groups.map {
            HouseholdMember(householdID: $0.id, userID: Self.user.id, displayName: "Testperson", role: "admin")
        })
    }

    func createGroup(name: String, displayName: String) async throws -> UUID { throw GroupFailure.server }
    func createInvite(householdID: UUID) async throws -> String { "ABCD2345" }
    func previewInvite(code: String) async throws -> InvitePreview? { nil }
    func join(code: String, displayName: String) async throws -> UUID { throw GroupFailure.invalidCode }
    func leave(householdID: UUID) async throws { throw GroupFailure.server }
    func rename(householdID: UUID, userID: UUID, displayName: String) async throws { throw GroupFailure.server }
}
#endif
