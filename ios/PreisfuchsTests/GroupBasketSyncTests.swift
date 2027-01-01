import Foundation
import PreisfuchsData
import PreisfuchsDomain
import Testing
@testable import Preisfuchs

/// Gemeinsame Körbe auf dem iPhone mit gemockten Diensten (kein Server, kein zweites Konto): Abgleich von Gruppenkörben,
/// „Gemeinsam bearbeiten“, Nur-lesen ohne Plus und Verlassen (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“).
@Suite("Gemeinsame Körbe: Abgleich und Teilen")
@MainActor
struct GroupBasketSyncTests {
    @Test func offerFeedRequiresCompleteGroupStatusAndBlocksPlusGroups() async throws {
        let setup = try await Setup(groups: [family], lists: [])
        let groups = setup.model.groups
        #expect(!groups.allowsOfferFeedAd)
        try await groups.refresh()
        #expect(!groups.allowsOfferFeedAd)

        func limit(plus: Bool) -> HouseholdLimit {
            HouseholdLimit(householdID: family.id, plus: plus, members: 2, memberLimit: 2,
                           lists: 1, listLimit: 1, liveListID: groupList)
        }
        await setup.groups.setLimit(limit(plus: false))
        try await groups.refresh()
        #expect(groups.allowsOfferFeedAd)
        groups.invalidateOfferFeedAd()
        #expect(!groups.allowsOfferFeedAd)
        let incomplete = Data(#"{"household_id":"\#(family.id)"}"#.utf8)
        await setup.groups.setLimit(try JSONDecoder().decode(HouseholdLimit.self, from: incomplete))
        try await groups.refresh()
        #expect(!groups.allowsOfferFeedAd)
        await setup.groups.setLimit(limit(plus: true))
        try await groups.refresh()
        #expect(!groups.allowsOfferFeedAd)
        await setup.groups.setLimit(limit(plus: false))
        try await groups.refresh()
        #expect(groups.allowsOfferFeedAd)

        await setup.groups.rejectOverview()
        await #expect(throws: GroupFailure.network) { try await groups.refresh() }
        #expect(!groups.allowsOfferFeedAd)
    }

    @Test("Gruppenkorb erscheint, lässt sich nutzen, gleicht Menge, Haken und Entfernen ab und zeigt „von Anna“")
    func groupBasketSyncs() async throws {
        let setup = try await Setup(groups: [family], lists: [AccountBasket(id: groupList, householdID: family.id, name: "WG-Korb")])
        await setup.server.setItems(groupList, [
            "milk_15": BasketLine(quantity: 2, checked: false),
            "butter_250": BasketLine(quantity: 1, checked: true),
        ], authors: [
            "milk_15": BasketItemAuthors(addedBy: anna, checkedBy: nil),
            "butter_250": BasketItemAuthors(addedBy: me, checkedBy: anna),
        ])
        let model = setup.model
        await sync(model)

        let shared = try #require(model.savedBaskets.baskets.first { $0.link?.listID == groupList })
        #expect(shared.name == "WG-Korb")
        #expect(model.sharedGroupID(of: shared) == family.id)
        #expect(model.partners(of: shared).map(\.displayName) == ["Anna"])
        #expect(Set(shared.products.map(\.id)) == ["milk_15", "butter_250"])
        #expect(shared.products.allSatisfy { $0.name != "Artikel aus deinem Konto" })

        model.selectBasket(shared.id)
        #expect(model.shoppingProgress.quantity(for: "milk_15") == 2)
        #expect(model.shoppingProgress.isChecked("butter_250"))
        #expect(model.byline(for: "milk_15") == "von Anna")
        #expect(model.byline(for: "butter_250") == "von Anna")

        // Eigene Änderungen gehen hoch.
        let pasta = try #require(model.products.first { $0.id == "pasta_500" })
        model.setShoppingQuantity(3, for: "milk_15")
        model.toggleShopping(pasta)
        model.shoppingProgress.toggle("butter_250")
        await sync(model)
        #expect(await setup.server.items[groupList] == [
            "milk_15": BasketLine(quantity: 3, checked: false),
            "butter_250": BasketLine(quantity: 1, checked: false),
            "pasta_500": BasketLine(quantity: 1, checked: false),
        ])
        #expect(model.byline(for: "pasta_500") == nil)

        // Annas Änderungen kommen an: Butter entfernt, Milch abgehakt.
        await setup.server.setItems(groupList, [
            "milk_15": BasketLine(quantity: 3, checked: true),
            "pasta_500": BasketLine(quantity: 1, checked: false),
        ], authors: [
            "milk_15": BasketItemAuthors(addedBy: anna, checkedBy: anna),
            "pasta_500": BasketItemAuthors(addedBy: me, checkedBy: nil),
        ])
        await sync(model)
        #expect(model.shoppingIDs == ["milk_15", "pasta_500"])
        #expect(model.shoppingProgress.isChecked("milk_15"))
        #expect(model.byline(for: "milk_15") == "von Anna")
        #expect(model.byline(for: "pasta_500") == nil)
    }

    @Test("Ein Web-Gruppenkorb löst Haushalts-Basics auch ohne Preis auf")
    func resolvesSharedUnpricedHouseholdTypes() async throws {
        let setup = try await Setup(groups: [family],
                                    lists: [AccountBasket(id: groupList, householdID: family.id, name: "Haushalt")],
                                    basicsService: HouseholdMetadataBasics())
        let lines = [
            "toilet_paper_10": BasketLine(quantity: 2, checked: false),
            "kitchen_towels_4": BasketLine(quantity: 1, checked: true),
        ]
        await setup.server.setItems(groupList, lines)
        let model = setup.model
        await sync(model)

        let shared = try #require(model.savedBaskets.baskets.first { $0.link?.listID == groupList })
        model.selectBasket(shared.id)
        #expect(model.basicSummaries.isEmpty)
        let toiletPaper = try #require(model.shoppingProducts.first { $0.id == "toilet_paper_10" })
        let kitchenRolls = try #require(model.shoppingProducts.first { $0.id == "kitchen_towels_4" })
        #expect(toiletPaper.name == "Toilettenpapier")
        #expect(toiletPaper.packageSize == "10 Rollen")
        #expect(kitchenRolls.name == "Küchenrollen")
        #expect(kitchenRolls.packageSize == "4 Rollen")
        #expect(BasicProduct.isBasic(toiletPaper))
        #expect(model.shoppingProducts.allSatisfy { $0.prices.isEmpty })
        #expect(model.shoppingProgress.quantity(for: toiletPaper.id) == 2)
        #expect(model.shoppingProgress.isChecked(kitchenRolls.id))
        await sync(model)
        #expect(await setup.server.items[groupList] == lines)
        #expect(model.shoppingProducts.map(\.id).sorted() == [kitchenRolls.id, toiletPaper.id])
    }

    @Test("Eine Gruppe ohne Korb bleibt sichtbar und nutzt dieselbe Gruppeneinladung")
    func emptyGroupCanInvite() async throws {
        let setup = try await Setup(groups: [family], lists: [])
        await sync(setup.model)

        #expect(setup.model.groups.households == [family])
        #expect(setup.model.baskets(in: family.id).isEmpty)
        #expect(setup.model.groups.overview.members(of: family.id).count == 2)
        let code = try await setup.model.groups.createInvite(for: family.id)
        #expect(GroupInvite.message(groupName: family.name, code: code).contains(code))
    }

    @Test("Zwei Körbe werden direkt in der Gruppe angelegt und unabhängig umbenannt")
    func createsAndRenamesGroupBaskets() async throws {
        let setup = try await Setup(groups: [family], lists: [])
        await sync(setup.model)
        let first = UUID()
        let second = UUID()
        let active = setup.model.activeBasket.id

        try await setup.model.createGroupBasket(first, name: "Wocheneinkauf", in: family.id)
        try await setup.model.createGroupBasket(second, name: "Vorrat", in: family.id)
        #expect(await setup.server.household(of: first) == family.id)
        #expect(await setup.server.household(of: second) == family.id)
        #expect(setup.model.activeBasket.id == active)
        let basket = try #require(setup.model.baskets(in: family.id).first { $0.link?.listID == second })
        try await setup.model.renameGroupBasket(basket.id, to: "Großeinkauf", in: family.id)
        #expect(Set(setup.model.baskets(in: family.id).map(\.name)) == ["Wocheneinkauf", "Großeinkauf"])
        #expect(try await setup.server.lists().first { $0.id == second }?.name == "Großeinkauf")
    }

    @Test("Nach verlorenem Server-Ack gibt es keinen Privatkorb und die Wiederholung nutzt dieselbe ID")
    func groupBasketCreateRetry() async throws {
        let setup = try await Setup(groups: [family], lists: [])
        await sync(setup.model)
        let before = setup.model.savedBaskets.baskets
        let request = UUID()
        await setup.server.loseCreateResponse()
        await #expect(throws: URLError.self) {
            try await setup.model.createGroupBasket(request, name: "Abend", in: family.id)
        }
        #expect(setup.model.savedBaskets.baskets == before)

        try await setup.model.createGroupBasket(request, name: "Abend", in: family.id)
        #expect(setup.model.baskets(in: family.id).map { $0.link?.listID } == [request])
        #expect(try await setup.server.lists().filter { $0.householdID == family.id }.count == 1)
    }

    @Test("Link bleibt bei der Anmeldung erhalten und doppelte Zustellung führt zu einem Beitritt")
    func invitationWaitsForLoginAndJoinsOnce() async throws {
        let setup = try await Setup(groups: [], lists: [], signedIn: false)
        await setup.groups.offerInvite(to: family)
        let invitation = GroupInvitation(code: "ABCD2345")
        await invitation.open(using: setup.model)
        #expect(await setup.groups.joinCalls == 0)
        _ = await setup.model.account.verify(email: "ich@example.org", code: "123456")
        let user = try #require(setup.model.account.user)
        let first = Task { await invitation.open(using: setup.model) }
        let duplicate = Task { await invitation.open(using: setup.model) }
        await first.value
        await duplicate.value
        #expect(invitation.phase(for: user.id) == .joined(family.id))
        #expect(await setup.groups.joinCalls == 1)

        let repeated = GroupInvitation(code: "ABCD2345")
        await repeated.open(using: setup.model)
        #expect(repeated.phase(for: user.id) == .joined(family.id))
        #expect(await setup.groups.joinCalls == 1)
    }

    @Test("Wiederholung erkennt den Beitritt, wenn die einmalige Einladung schon verbraucht wurde")
    func inviteRetryAfterLostResponse() async throws {
        let setup = try await Setup(groups: [], lists: [])
        await setup.groups.offerInvite(to: family)
        await setup.groups.loseJoinResponse()
        let user = try #require(setup.model.account.user)
        let invitation = GroupInvitation(code: "ABCD2345")

        await invitation.open(using: setup.model)
        #expect(invitation.phase(for: user.id) == .failed(.network))
        await invitation.open(using: setup.model, retry: true)
        #expect(invitation.phase(for: user.id) == .joined(family.id))
        #expect(await setup.groups.joinCalls == 1)
    }

    @Test("Beim Wechsel zwischen Gruppen bleiben Zuordnung und Leserechte am gewählten Korb")
    func selectsBasketAcrossGroups() async throws {
        let second = Household(id: UUID(), name: "WG")
        let older = UUID()
        let first = UUID()
        let other = UUID()
        let setup = try await Setup(groups: [family, second], limits: [
            family.id: HouseholdLimit(householdID: family.id, plus: false, members: 2, memberLimit: 2,
                                      lists: 2, listLimit: 1, liveListID: older),
        ], lists: [
            AccountBasket(id: older, householdID: family.id, name: "Familie"),
            AccountBasket(id: first, householdID: family.id, name: "Archiv"),
            AccountBasket(id: other, householdID: second.id, name: "Wocheneinkauf"),
        ])
        await sync(setup.model)
        let readOnly = try #require(setup.model.baskets(in: family.id).first { $0.link?.listID == first })
        let writable = try #require(setup.model.baskets(in: second.id).first)

        setup.model.selectBasket(readOnly.id)
        #expect(!setup.model.canEditActiveBasket)
        #expect(!setup.model.canRenameGroupBasket(readOnly))
        setup.model.selectBasket(writable.id)
        #expect(setup.model.canEditActiveBasket)
        #expect(setup.model.canRenameGroupBasket(writable))
        #expect(await setup.server.household(of: first) == family.id)
        #expect(await setup.server.household(of: other) == second.id)
    }

    @Test("Einladung ohne Vorschau und serverseitiges Gruppenlimit erscheinen als getrennte Fehler")
    func invitationFailures() async throws {
        let setup = try await Setup(groups: [], lists: [])
        let user = try #require(setup.model.account.user)
        let expired = GroupInvitation(code: "ABCD2345")
        await expired.open(using: setup.model)
        #expect(expired.phase(for: user.id) == .failed(.invalidCode))
        #expect(await setup.groups.joinCalls == 0)

        await setup.groups.offerInvite(to: family)
        await setup.groups.rejectJoin(.plusRequired)
        let full = GroupInvitation(code: "ABCD2345")
        await full.open(using: setup.model)
        #expect(full.phase(for: user.id) == .failed(.plusRequired))
        await setup.groups.rejectJoin(.network)
        await full.open(using: setup.model, retry: true)
        #expect(full.phase(for: user.id) == .failed(.network))
        await setup.groups.rejectJoin(nil)
        await full.open(using: setup.model, retry: true)
        #expect(full.phase(for: user.id) == .joined(family.id))
    }

    @Test("Ohne Plus ist nur der älteste Gruppenkorb änderbar; ein anderer bleibt nur lesbar und lädt nichts hoch")
    func readOnlyWithoutPlus() async throws {
        let live = UUID()
        let limits = [family.id: HouseholdLimit(householdID: family.id, plus: false, members: 2, memberLimit: 2, lists: 2,
                                                listLimit: 1, liveListID: live)]
        let setup = try await Setup(groups: [family], limits: limits, lists: [
            AccountBasket(id: live, householdID: family.id, name: "Wochenkorb"),
            AccountBasket(id: groupList, householdID: family.id, name: "Party"),
        ])
        await setup.server.setItems(groupList, ["milk_15": BasketLine(quantity: 1, checked: false)])
        let model = setup.model
        await sync(model)

        let party = try #require(model.savedBaskets.baskets.first { $0.link?.listID == groupList })
        #expect(party.link?.readOnly == true)
        model.selectBasket(party.id)
        #expect(!model.canEditActiveBasket)
        let pasta = try #require(model.products.first { $0.id == "pasta_500" })
        model.toggleShopping(pasta)
        model.setShoppingQuantity(5, for: "milk_15")
        #expect(model.shoppingIDs == ["milk_15"])
        await sync(model)
        #expect(await setup.server.pushCount(groupList) == 0)
        #expect(await setup.server.items[groupList] == ["milk_15": BasketLine(quantity: 1, checked: false)])
    }

    @Test("„Gemeinsam bearbeiten“ ohne Gruppe: „Mein Haushalt“ entsteht, der eigene Korb wandert mit Artikeln hinein")
    func togetherCreatesHousehold() async throws {
        let setup = try await Setup(groups: [], lists: [])
        let model = setup.model
        for id in ["milk_15", "butter_250", "pasta_500"] {
            model.toggleShopping(try #require(model.products.first { $0.id == id }))
        }
        await sync(model)
        let listID = try #require(model.activeBasket.link?.listID)
        #expect(await setup.server.household(of: listID) == personalHousehold)

        let outcome = try await model.shareTogether(model.activeBasket.id)
        guard case let .invite(code, group) = outcome else {
            Issue.record("Erwartet: Einladung, bekommen: \(outcome)")
            return
        }
        #expect(code == "ABCD2345")
        #expect(group.name == "Mein Haushalt")
        #expect(await setup.groups.createdNames == ["Mein Haushalt"])
        #expect(await setup.server.household(of: listID) == group.id)
        #expect(model.isShared(model.activeBasket))
        #expect(model.activeBasket.link?.listID == listID)
        #expect(await setup.server.items[listID]?.count == 3)
        // Ein zweites „Gemeinsam bearbeiten“ lädt nur erneut ein.
        let again = try await model.shareTogether(model.activeBasket.id)
        #expect(again == .invite(code: "ABCD2345", group: group))
        #expect(await setup.groups.createdNames.count == 1)
        #expect(await setup.groups.invites == 2)
    }

    @Test("„Gemeinsam bearbeiten“ vor dem ersten Abgleich legt den Korb direkt in der Gruppe an und lädt die Artikel hoch")
    func togetherBeforeFirstSync() async throws {
        let setup = try await Setup(groups: [family], lists: [])
        let model = setup.model
        for id in ["milk_15", "bananas_1kg", "pasta_500"] {
            model.toggleShopping(try #require(model.products.first { $0.id == id }))
        }
        let outcome = try await model.shareTogether(model.activeBasket.id)
        #expect(outcome == .invite(code: "ABCD2345", group: family))
        let listID = try #require(model.activeBasket.link?.listID)
        #expect(await setup.server.household(of: listID) == family.id)
        let uploaded = await setup.server.items[listID] ?? [:]
        #expect(Set(uploaded.keys) == ["milk_15", "bananas_1kg", "pasta_500"])
    }

    @Test("Mehrere Gruppen: Die App fragt nach der Gruppe")
    func chooseGroup() async throws {
        let wg = Household(id: UUID(), name: "WG", kind: "wg", emoji: "🏡")
        let setup = try await Setup(groups: [family, wg], lists: [])
        let model = setup.model
        model.toggleShopping(try #require(model.products.first { $0.id == "milk_15" }))
        #expect(try await model.shareTogether(model.activeBasket.id) == .chooseGroup([family, wg]))
        #expect(try await model.shareTogether(model.activeBasket.id, group: wg.id) == .invite(code: "ABCD2345", group: wg))
        #expect(model.sharedGroupID(of: model.activeBasket) == wg.id)
    }

    @Test("Verlassen: Gruppenkörbe bleiben als eigene Körbe im Konto")
    func leaveKeepsBaskets() async throws {
        let setup = try await Setup(groups: [family], lists: [AccountBasket(id: groupList, householdID: family.id, name: "WG-Korb")])
        await setup.server.setItems(groupList, ["milk_15": BasketLine(quantity: 2, checked: false)])
        let model = setup.model
        await sync(model)
        let shared = try #require(model.savedBaskets.baskets.first { $0.link?.listID == groupList })

        try await model.leaveGroup(family.id)
        let kept = try #require(model.savedBaskets.baskets.first { $0.id == shared.id })
        #expect(!model.isShared(kept))
        #expect(kept.link?.personal == true)
        #expect(kept.products.map(\.id) == ["milk_15"])
        let newList = try #require(kept.link?.listID)
        #expect(newList != groupList)
        #expect(await setup.server.household(of: newList) == personalHousehold)
        #expect(await setup.server.items[newList] == ["milk_15": BasketLine(quantity: 2, checked: false)])
        #expect(model.groups.households.isEmpty)
    }

    /// Wartet auf einen laufenden Abgleich (z. B. den kurz nach einer Änderung) und gleicht dann sicher ab.
    private func sync(_ model: PriceListModel) async {
        await model.waitForBasketSync()
        await model.syncBaskets()
    }
}

// MARK: - Testdaten

private let me = UUID(uuidString: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")!
private let anna = UUID(uuidString: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")!
private let personalHousehold = UUID(uuidString: "22222222-2222-4222-8222-222222222222")!
private let groupList = UUID(uuidString: "44444444-4444-4444-8444-444444444444")!
private let family = Household(id: UUID(uuidString: "11111111-1111-4111-8111-111111111111")!, name: "Mein Haushalt")

@MainActor
private struct Setup {
    let model: PriceListModel
    let server: FakeBasketServer
    let groups: FakeGroups

    init(groups households: [Household], limits: [UUID: HouseholdLimit] = [:], lists: [AccountBasket],
         signedIn: Bool = true, basicsService: (any BasicTypesServicing)? = nil) async throws {
        let suite = "group-baskets-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        server = FakeBasketServer(personal: personalHousehold, lists: lists)
        let members = households.flatMap { household in
            [HouseholdMember(householdID: household.id, userID: me, displayName: "Ich", role: "admin"),
             HouseholdMember(householdID: household.id, userID: anna, displayName: "Anna")]
        }
        groups = FakeGroups(server: server, overview: GroupOverview(households: households, members: members, limits: limits))
        let environment = AppEnvironment(origin: .demo, prices: DemoPriceService(), auth: GroupTestAuth(signedIn: signedIn),
                                         baskets: server, groups: groups)
        model = PriceListModel(environment: environment, defaults: defaults, basicsService: basicsService)
        await model.loadIfNeeded()
        await model.account.observe()
    }
}

private struct HouseholdMetadataBasics: BasicTypesServicing {
    func basicSummaries() async throws -> [BasicSummary] { [] }
    func basicOffers(type: String) async throws -> [BasicOffer] { [] }

    func basicTypeMetadata(types: [String]) async throws -> [BasicTypeMetadata] {
        let payload = #"""
        [
          {"id":"toilet_paper_10","name":"Toilettenpapier (je 10 Rollen)","reference_amount":10,"reference_unit":"Rollen"},
          {"id":"kitchen_towels_4","name":"Küchenrollen (je 4 Rollen)","reference_amount":"4","reference_unit":"Rollen"}
        ]
        """#
        return try PriceDecoding.makeDecoder().decode([BasicTypeMetadata].self, from: Data(payload.utf8))
            .filter { types.contains($0.id) }
    }
}

private actor FakeBasketServer: BasketSyncing {
    let personal: UUID
    private var lists: [AccountBasket]
    private(set) var items: [UUID: [String: BasketLine]] = [:]
    private var authors: [UUID: [String: BasketItemAuthors]] = [:]
    private var pushes: [UUID: Int] = [:]
    private var dropsNextCreateResponse = false

    func loseCreateResponse() { dropsNextCreateResponse = true }

    init(personal: UUID, lists: [AccountBasket]) {
        self.personal = personal
        self.lists = lists
    }

    func setItems(_ id: UUID, _ lines: [String: BasketLine], authors: [String: BasketItemAuthors] = [:]) {
        items[id] = lines
        self.authors[id] = authors
    }

    func household(of id: UUID) -> UUID? { lists.first { $0.id == id }?.householdID }
    func pushCount(_ id: UUID) -> Int { pushes[id] ?? 0 }

    /// RLS nach dem Verlassen: Körbe der Gruppe sind nicht mehr sichtbar.
    func hide(household: UUID) { lists.removeAll { $0.householdID == household } }

    func personalHousehold(email: String?) async throws -> UUID { personal }
    func lists() async throws -> [AccountBasket] { lists }
    func limitedGroups() async throws -> [UUID: UUID] { [:] }

    func create(_ id: UUID, household: UUID, name: String) async throws {
        guard !lists.contains(where: { $0.id == id }) else { return }
        lists.append(AccountBasket(id: id, householdID: household, name: name))
        if dropsNextCreateResponse {
            dropsNextCreateResponse = false
            throw URLError(.networkConnectionLost)
        }
    }

    func rename(_ id: UUID, name: String) async throws {
        guard let index = lists.firstIndex(where: { $0.id == id }) else { return }
        lists[index] = AccountBasket(id: id, householdID: lists[index].householdID, name: name)
    }

    func delete(_ id: UUID, household: UUID) async throws { lists.removeAll { $0.id == id } }

    func move(_ id: UUID, to household: UUID) async throws {
        guard let index = lists.firstIndex(where: { $0.id == id }) else { return }
        lists[index] = AccountBasket(id: id, householdID: household, name: lists[index].name)
    }

    func items(_ id: UUID) async throws -> RemoteBasketItems {
        RemoteBasketItems(lines: items[id] ?? [:], authors: authors[id] ?? [:])
    }

    func push(_ id: UUID, from remote: [String: BasketLine], to merged: [String: BasketLine]) async throws {
        var current = items[id] ?? [:]
        for (key, line) in merged where remote[key] != line {
            current[key] = line
            let addedBy = authors[id]?[key]?.addedBy ?? me
            authors[id, default: [:]][key] = BasketItemAuthors(addedBy: addedBy, checkedBy: line.checked ? me : nil)
        }
        for key in remote.keys where merged[key] == nil { current.removeValue(forKey: key) }
        items[id] = current
        pushes[id, default: 0] += 1
    }
}

private actor FakeGroups: GroupServicing {
    let server: FakeBasketServer
    private var current: GroupOverview
    private(set) var createdNames: [String] = []
    private(set) var invites = 0
    private(set) var joinCalls = 0
    private var inviteGroup: Household?
    private var joinFailure: GroupFailure?
    private var dropsNextJoinResponse = false
    private var rejectsOverview = false

    func loseJoinResponse() { dropsNextJoinResponse = true }
    func offerInvite(to group: Household) { inviteGroup = group }
    func rejectJoin(_ failure: GroupFailure?) { joinFailure = failure }

    init(server: FakeBasketServer, overview: GroupOverview) {
        self.server = server
        current = overview
    }

    func setLimit(_ limit: HouseholdLimit) { current.limits[limit.householdID] = limit }
    func rejectOverview() { rejectsOverview = true }

    func overview() async throws -> GroupOverview {
        if rejectsOverview { throw GroupFailure.network }
        return current
    }

    func createGroup(name: String, displayName: String) async throws -> UUID {
        let id = UUID()
        createdNames.append(name)
        current = GroupOverview(households: current.households + [Household(id: id, name: name)],
                                members: current.members + [HouseholdMember(householdID: id, userID: me,
                                                                            displayName: displayName, role: "admin")],
                                limits: current.limits)
        return id
    }

    func createInvite(householdID: UUID) async throws -> String {
        invites += 1
        return "ABCD2345"
    }

    func previewInvite(code: String) async throws -> InvitePreview? {
        inviteGroup.map { InvitePreview(householdID: $0.id, name: $0.name, kind: $0.kind, emoji: $0.emoji, memberCount: 1) }
    }

    func join(code: String, displayName: String) async throws -> UUID {
        joinCalls += 1
        if let joinFailure { throw joinFailure }
        guard let inviteGroup else { throw GroupFailure.invalidCode }
        current.households.append(inviteGroup)
        current.members.append(HouseholdMember(householdID: inviteGroup.id, userID: me, displayName: displayName))
        if dropsNextJoinResponse {
            dropsNextJoinResponse = false
            self.inviteGroup = nil
            throw GroupFailure.network
        }
        return inviteGroup.id
    }

    func leave(householdID: UUID) async throws {
        current = GroupOverview(households: current.households.filter { $0.id != householdID },
                                members: current.members.filter { $0.householdID != householdID },
                                limits: current.limits.filter { $0.key != householdID })
        await server.hide(household: householdID)
    }

    func rename(householdID: UUID, userID: UUID, displayName: String) async throws {}
}

private actor GroupTestAuth: AuthClient {
    nonisolated let user = AuthUser(id: me, email: "ich@example.org")
    nonisolated let signedIn: Bool

    init(signedIn: Bool) { self.signedIn = signedIn }

    func sendEmailCode(to email: String) async throws {}
    func signInWithPassword(email: String, password: String) async throws -> AuthUser { throw AuthFailure.network }
    func verifyEmailCode(email: String, code: String) async throws -> AuthUser { user }
    func signInWithApple(idToken: String, rawNonce: String) async throws -> AuthUser { user }
    func signInWithBrowser(
        _ provider: SocialProvider,
        launch: @escaping @MainActor @Sendable (URL) async throws -> URL
    ) async throws -> AuthUser { user }
    func signOut() async throws {}
    func deleteAccount() async throws {}

    nonisolated func authStateStream() -> AsyncStream<AccountSessionState> {
        let user = signedIn ? self.user : nil
        return AsyncStream { continuation in
            continuation.yield(user.map(AccountSessionState.signedIn) ?? .guest)
            continuation.finish()
        }
    }
}
