import Foundation
import Supabase

struct AccountBasket: Decodable, Sendable {
    let id: UUID
    let householdID: UUID
    let name: String

    enum CodingKeys: String, CodingKey {
        case id, name
        case householdID = "household_id"
    }
}

/// Wer einen Artikel eines gemeinsamen Korbs hinzugefügt bzw. abgehakt hat (`added_by`, `checked_by`; setzt der Server).
struct BasketItemAuthors: Codable, Equatable, Sendable {
    var addedBy: UUID?
    var checkedBy: UUID?
}

/// Artikel eines Serverkorbs mit ihren Urhebern.
struct RemoteBasketItems: Equatable, Sendable {
    var lines: [String: BasketLine]
    var authors: [String: BasketItemAuthors] = [:]
}

/// Abgleich der Körbe im Konto (`shared_lists`, `shared_list_items`): eigene Körbe im persönlichen Haushalt,
/// gemeinsame Körbe in Gruppen. Tests setzen einen eigenen Dienst ein.
protocol BasketSyncing: Sendable {
    func personalHousehold(email: String?) async throws -> UUID
    func lists() async throws -> [AccountBasket]
    /// Gruppe ohne Plus → ihr einziger änderbarer Korb.
    func limitedGroups() async throws -> [UUID: UUID]
    func create(_ id: UUID, household: UUID, name: String) async throws
    func rename(_ id: UUID, name: String) async throws
    func delete(_ id: UUID, household: UUID) async throws
    /// Eigenen Korb in eine Gruppe legen; Artikel bleiben (Server prüft die Plus-Grenze).
    func move(_ id: UUID, to household: UUID) async throws
    func items(_ id: UUID) async throws -> RemoteBasketItems
    func push(_ id: UUID, from remote: [String: BasketLine], to merged: [String: BasketLine]) async throws
}

struct SupabaseBasketService: BasketSyncing {
    let client: SupabaseClient

    private struct HouseholdName: Encodable {
        let p_display_name: String
    }

    private struct NewList: Encodable {
        let id: UUID
        let household_id: UUID
        let name: String
    }

    private struct Name: Encodable {
        let name: String
    }

    private struct Household: Encodable {
        let household_id: UUID
    }

    private struct Limit: Decodable {
        let household_id: UUID
        let live_list_id: UUID?
        let plus: Bool
    }

    private struct Item: Encodable {
        let list_id: UUID
        let product_id: String
        let quantity: Int
        let checked: Bool
    }

    private struct Row: Decodable {
        let product_id: String
        let quantity: Int
        let checked: Bool
        let added_by: UUID?
        let checked_by: UUID?
    }

    func personalHousehold(email: String?) async throws -> UUID {
        let name = email?.split(separator: "@").first.map(String.init) ?? "Ich"
        return try await client.rpc("ensure_personal_household", params: HouseholdName(p_display_name: String(name.prefix(30))))
            .execute().value
    }

    func lists() async throws -> [AccountBasket] {
        try await client.from("shared_lists").select("id, household_id, name").order("created_at").execute().value
    }

    func limitedGroups() async throws -> [UUID: UUID] {
        let limits: [Limit] = try await client.rpc("my_household_limits").execute().value
        return limits.reduce(into: [:]) { result, limit in
            if !limit.plus, let list = limit.live_list_id { result[limit.household_id] = list }
        }
    }

    func create(_ id: UUID, household: UUID, name: String) async throws {
        // Dieselbe ID bleibt nach einem Verbindungsabbruch für den nächsten Versuch erhalten.
        try await client.from("shared_lists")
            .upsert(NewList(id: id, household_id: household, name: name), onConflict: "id", ignoreDuplicates: true)
            .execute()
    }

    func rename(_ id: UUID, name: String) async throws {
        try await client.from("shared_lists").update(Name(name: name)).eq("id", value: id.uuidString).execute()
    }

    func delete(_ id: UUID, household: UUID) async throws {
        try await client.from("shared_lists").delete().eq("id", value: id.uuidString)
            .eq("household_id", value: household.uuidString).execute()
    }

    func move(_ id: UUID, to household: UUID) async throws {
        try await client.from("shared_lists").update(Household(household_id: household))
            .eq("id", value: id.uuidString).execute()
    }

    func items(_ id: UUID) async throws -> RemoteBasketItems {
        let rows: [Row] = try await client.from("shared_list_items")
            .select("product_id, quantity, checked, added_by, checked_by").eq("list_id", value: id.uuidString)
            .execute().value
        var items = RemoteBasketItems(lines: [:])
        for row in rows where items.lines[row.product_id] == nil {
            items.lines[row.product_id] = BasketLine(quantity: min(99, max(1, row.quantity)), checked: row.checked)
            items.authors[row.product_id] = BasketItemAuthors(addedBy: row.added_by, checkedBy: row.checked_by)
        }
        return items
    }

    func push(_ id: UUID, from remote: [String: BasketLine], to merged: [String: BasketLine]) async throws {
        let changed = merged.compactMap { key, line in
            remote[key] == line ? nil : Item(list_id: id, product_id: key, quantity: line.quantity, checked: line.checked)
        }
        if !changed.isEmpty {
            try await client.from("shared_list_items").upsert(changed, onConflict: "list_id,product_id").execute()
        }
        let removed = Set(remote.keys).subtracting(merged.keys)
        if !removed.isEmpty {
            try await client.from("shared_list_items").delete().eq("list_id", value: id.uuidString)
                .in("product_id", values: Array(removed)).execute()
        }
    }
}
