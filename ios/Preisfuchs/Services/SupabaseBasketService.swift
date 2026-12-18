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

struct SupabaseBasketService: Sendable {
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

    private struct Limit: Decodable {
        let household_id: UUID
        let live_list_id: UUID?
        let plus: Bool
    }

    private struct Item: Codable {
        let list_id: UUID
        let product_id: String
        let quantity: Int
        let checked: Bool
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

    func items(_ id: UUID) async throws -> [String: BasketLine] {
        let rows: [Item] = try await client.from("shared_list_items")
            .select("list_id, product_id, quantity, checked").eq("list_id", value: id.uuidString).execute().value
        return Dictionary(rows.map { row in
            (row.product_id, BasketLine(quantity: min(99, max(1, row.quantity)), checked: row.checked))
        }, uniquingKeysWith: { first, _ in first })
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
