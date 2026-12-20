import Foundation
import PreisfuchsData
import PreisfuchsDomain

/// Gemeinsame Körbe auf dem iPhone (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“): Körbe einer Gruppe
/// gleicht `syncBaskets` wie eigene Körbe ab; hier liegen Teilen, Beitreten, Verlassen und die Namen für die Anzeige.
extension PriceListModel {
    /// Ergebnis von „Gemeinsam bearbeiten“.
    enum TogetherOutcome: Equatable {
        /// Der Korb liegt in der Gruppe; der Code ist zum Teilen bereit.
        case invite(code: String, group: Household)
        /// Mehrere Gruppen: Die App fragt, in welche.
        case chooseGroup([Household])
    }

    /// Gruppe eines gemeinsamen Korbs; nil bei eigenen, abgelösten oder fremden Körben.
    func sharedGroupID(of basket: SavedBasket) -> UUID? {
        guard let link = basket.link, link.owner == account.user?.id, !link.personal, link.detached != true else {
            return nil
        }
        return link.householdID
    }

    func isShared(_ basket: SavedBasket) -> Bool { sharedGroupID(of: basket) != nil }

    /// Andere Personen der Gruppe des Korbs (für „Gemeinsam mit Anna“ und die Initialen-Kreise).
    func partners(of basket: SavedBasket) -> [HouseholdMember] {
        guard let group = sharedGroupID(of: basket) else { return [] }
        return groups.overview.partners(in: group, excluding: account.user?.id)
    }

    /// „von Anna“ an einem Artikel des aktiven Korbs, den jemand anderes hinzugefügt oder abgehakt hat.
    func byline(for productID: String) -> String? {
        let basket = activeBasket
        guard let group = sharedGroupID(of: basket), let authors = basket.link?.authors?[productID] else { return nil }
        let me = account.user?.id
        let candidates = [shoppingProgress.isChecked(productID) ? authors.checkedBy : nil, authors.addedBy]
        guard let other = candidates.compactMap({ $0 }).first(where: { $0 != me }),
              let name = groups.overview.displayName(of: other, in: group) else { return nil }
        return SharedBasketText.byline(name)
    }

    /// Gemeinsame Körbe einer Gruppe auf diesem Gerät.
    func baskets(in householdID: UUID) -> [SavedBasket] {
        savedBaskets.baskets.filter { sharedGroupID(of: $0) == householdID }
    }

    /// „Gemeinsam bearbeiten“: Gibt es keine Gruppe, entsteht „Mein Haushalt“; bei mehreren fragt die App
    /// (`group` = Antwort). Der Korb kommt in die Gruppe, danach gibt es einen Einladungscode.
    func shareTogether(_ basketID: UUID, group chosen: UUID? = nil) async throws -> TogetherOutcome {
        guard let user = account.user, groups.isAvailable, environment.baskets != nil else {
            throw GroupFailure.loginRequired
        }
        try await groups.refresh()
        guard let basket = savedBaskets.baskets.first(where: { $0.id == basketID }) else { throw GroupFailure.server }
        let target: Household
        if let current = sharedGroupID(of: basket), let group = groups.overview.group(current) {
            target = group
        } else if let chosen, let group = groups.overview.group(chosen) {
            target = group
        } else if groups.households.count > 1 {
            return .chooseGroup(groups.households)
        } else if let only = groups.households.first {
            target = only
        } else {
            let id = try await groups.createGroup(name: GroupDefaults.householdName,
                                                  displayName: GroupDefaults.displayName(email: user.email))
            target = groups.overview.group(id) ?? Household(id: id, name: GroupDefaults.householdName)
        }
        if sharedGroupID(of: basket) == nil {
            try await move(basketID, to: target.id, userID: user.id)
            await syncBaskets()
        }
        let code = try await groups.createInvite(for: target.id)
        return .invite(code: code, group: target)
    }

    /// Mit Code einer Gruppe beitreten; ihre Körbe erscheinen danach in „Körbe verwalten“.
    func joinGroup(code: String, displayName: String) async throws -> UUID {
        let id = try await groups.join(code: code, displayName: displayName)
        await syncBaskets()
        return id
    }

    /// Beim Link ist die Vorschau die serverseitige Prüfung. Bestehende Mitglieder öffnen die Gruppe direkt.
    func acceptGroupInvite(
        _ code: String, for user: AuthUser, verifiedGroup: UUID?, remember: (UUID) -> Void
    ) async throws -> UUID {
        try verifyBasketSession(user.id)
        try await groups.refresh()
        try verifyBasketSession(user.id)
        // Mit einer zuvor geprüften Einladung lässt sich der Beitritt nach verlorener Antwort bestätigen.
        if let verifiedGroup, groups.overview.group(verifiedGroup) != nil { return verifiedGroup }

        guard let preview = try await groups.preview(code: code) else { throw GroupFailure.invalidCode }
        try verifyBasketSession(user.id)
        remember(preview.householdID)
        if groups.overview.group(preview.householdID) != nil { return preview.householdID }

        let group = try await groups.join(code: code, displayName: GroupDefaults.displayName(email: user.email))
        try verifyBasketSession(user.id)
        guard group == preview.householdID else { throw GroupFailure.server }
        groups.rememberJoinedGroup(preview)
        await syncBaskets()
        try verifyBasketSession(user.id)
        return group
    }

    /// Gruppe verlassen. Ihre Körbe bleiben wie in der Android-App als eigene Körbe erhalten (im Konto neu angelegt).
    func leaveGroup(_ householdID: UUID) async throws {
        guard let user = account.user else { throw GroupFailure.loginRequired }
        try await groups.leave(householdID)
        await waitForBasketSync()
        for basket in savedBaskets.baskets where basket.link?.owner == user.id && basket.link?.householdID == householdID
            && basket.link?.personal == false {
            var own = basket
            own.link = BasketLink(owner: user.id, listID: UUID())
            updateBasket(own)
        }
        await syncBaskets()
    }

    /// Den Korb in die Gruppe legen: Gibt es ihn schon im Konto, wandert er mit seinen Artikeln; sonst entsteht er dort,
    /// und der nächste Abgleich lädt die Artikel hoch.
    private func move(_ basketID: UUID, to householdID: UUID, userID: UUID) async throws {
        guard let service = environment.baskets else { throw GroupFailure.loginRequired }
        await waitForBasketSync()
        syncingBaskets = true
        defer { syncingBaskets = false }
        let lists = try await service.lists()
        try verifyBasketSession(userID)
        guard var basket = savedBaskets.baskets.first(where: { $0.id == basketID }) else { return }
        if let link = basket.link, link.owner == userID, lists.contains(where: { $0.id == link.listID }) {
            try await service.move(link.listID, to: householdID)
            var moved = link
            moved.householdID = householdID
            moved.personal = false
            moved.detached = nil
            moved.readOnly = false
            basket.link = moved
        } else {
            let reusable = basket.link.flatMap { $0.owner == userID ? $0.listID : nil }
            let listID = reusable ?? UUID()
            try await service.create(listID, household: householdID, name: basket.name)
            basket.link = BasketLink(owner: userID, listID: listID, householdID: householdID, personal: false)
        }
        try verifyBasketSession(userID)
        basket.isSeed = false
        updateBasket(basket)
    }

    /// Wartet, bis ein laufender Abgleich fertig ist (höchstens rund 30 Sekunden).
    func waitForBasketSync() async {
        for _ in 0..<150 where syncingBaskets {
            try? await Task.sleep(for: .milliseconds(200))
        }
    }
}
