import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Profil → „Gemeinsam einkaufen“: Gruppen, neue Gruppe und Einladungscode, wie Android (mobile/src/app/familie/).
/// Ohne Konto geht es zur Anmeldung und danach zurück auf diese Seite.
struct GroupsScreen: View {
    let model: PriceListModel
    @State private var showsLogin = false
    @State private var showsNewGroup = false
    @State private var draft = ""
    @State private var isWorking = false
    @State private var failure: GroupFailure?

    private var households: [Household] { model.groups.households }

    var body: some View {
        ProfilePage {
            if model.account.user == nil {
                GroupsSignedOut { showsLogin = true }
            } else {
                content
            }
        }
        .navigationTitle(Wording.groups)
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $showsLogin) { LoginScreen(account: model.account, purpose: .groups) }
        .onChange(of: model.account.user?.id) { _, user in if user != nil { showsLogin = false } }
        .task(id: model.account.user?.id) {
            guard model.account.user != nil else { return }
            do { try await model.groups.refresh() } catch { failure = error.groupFailure }
        }
        .refreshable { try? await model.groups.refresh() }
        .alert("Neue Gruppe", isPresented: $showsNewGroup) {
            TextField("Name", text: $draft)
            Button("Abbrechen", role: .cancel) {}
            Button("Anlegen") { Task { await createGroup() } }
        } message: {
            Text("Zum Beispiel „Familie Berg“ oder „WG Lindenstraße“.")
        }
    }

    @ViewBuilder
    private var content: some View {
        if households.isEmpty && model.groups.isLoaded {
            ProfileNote("Tippe im \(Wording.basket) auf „\(Wording.share)“. Dann entsteht „\(GroupDefaults.householdName)“, "
                        + "und du kannst Partner, Familie oder WG einladen.",
                        title: "Noch keine Gruppe", systemImage: "person.2")
        }
        if !households.isEmpty {
            KorbloGroup("Deine Gruppen") {
                ForEach(Array(households.enumerated()), id: \.element.id) { index, household in
                    NavigationLink { GroupDetailScreen(model: model, householdID: household.id) } label: {
                        KorbloRow("\(household.emoji) \(household.name)", subtitle: subtitle(household),
                                  chevron: true, divider: index < households.count - 1)
                    }
                    .buttonStyle(.profileRow)
                    .accessibilityIdentifier("groups.group.\(index)")
                }
            }
        }
        KorbloGroup(footer: "Kostenlos: 1 Gruppe mit 2 Personen und 1 gemeinsamer \(Wording.basket). "
                    + "Mit Korblo Plus bis zu 3 Gruppen mit je 6 Personen.") {
            NavigationLink { JoinGroupScreen(model: model) } label: {
                KorbloRow(Wording.enterInviteCode, systemImage: "ticket", tint: AppColors.tintBlue, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("groups.join")
            Button {
                draft = ""
                showsNewGroup = true
            } label: {
                KorbloRow("Neue Gruppe", systemImage: "plus", tint: AppColors.tintGreen, divider: false)
            }
            .buttonStyle(.profileRow)
            .disabled(isWorking)
            .accessibilityIdentifier("groups.create")
        }
        GroupFailureView(failure: failure)
    }

    private func subtitle(_ household: Household) -> String {
        let people = model.groups.overview.members(of: household.id).count
        let baskets = model.baskets(in: household.id).count
        return "\(people == 1 ? "1 Person" : "\(people) Personen") · \(baskets == 1 ? "1 \(Wording.basket)" : "\(baskets) \(Wording.baskets)")"
    }

    private func createGroup() async {
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            _ = try await model.groups.createGroup(name: draft,
                                                   displayName: GroupDefaults.displayName(email: model.account.user?.email))
        } catch {
            failure = error.groupFailure
        }
    }
}

/// Ohne Konto: kurzer Satz und „Anmelden“.
private struct GroupsSignedOut: View {
    let login: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            ProfileNote("Teile deinen \(Wording.basket) mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort. "
                        + "Dafür brauchst du ein Konto.", title: Wording.groups, systemImage: "person.2")
            Button("Anmelden", action: login)
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("groups.login")
        }
    }
}

/// Fehler eines Gruppen-Aufrufs; bei der Plus-Grenze mit Weg zur Plus-Seite.
struct GroupFailureView: View {
    let failure: GroupFailure?

    var body: some View {
        if let failure {
            if failure.showsPlusLink {
                VStack(alignment: .leading, spacing: Metrics.Space.two) {
                    ProfileNote(failure.userMessage, title: "Korblo Plus", systemImage: "crown")
                    NavigationLink("Mehr zu Korblo Plus") { PlusScreen() }
                        .buttonStyle(.korbloSecondaryCompact)
                }
            } else {
                Text(failure.userMessage)
                    .korbloText(.body)
                    .foregroundStyle(AppColors.danger)
            }
        }
    }
}

/// Eine Gruppe: Mitglieder, Einladen, gemeinsame Körbe, eigener Name, Verlassen.
struct GroupDetailScreen: View {
    let model: PriceListModel
    let householdID: UUID
    var onOpenBasket: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var isWorking = false
    @State private var failure: GroupFailure?
    @State private var confirmsLeave = false
    @State private var showsRename = false
    @State private var draft = ""
    @State private var editsBasket = false
    @State private var editingBasketID: UUID?
    @State private var basketDraft = ""
    @State private var pendingCreation: BasketCreation?

    private struct BasketCreation {
        let id = UUID()
        let name: String
    }

    private var group: Household? { model.groups.overview.group(householdID) }
    private var members: [HouseholdMember] { model.groups.overview.members(of: householdID) }
    private var limit: HouseholdLimit? { model.groups.overview.limits[householdID] }
    private var me: HouseholdMember? { members.first { $0.userID == model.account.user?.id } }

    var body: some View {
        ProfilePage {
            if let group {
                content(group)
            } else {
                Text("Diese Gruppe gibt es nicht mehr oder du bist kein Mitglied.")
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .disabled(isWorking)
        .navigationTitle(group.map { "\($0.emoji) \($0.name)" } ?? Wording.groups)
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("„\(group?.name ?? "Gruppe")“ verlassen?", isPresented: $confirmsLeave,
                            titleVisibility: .visible) {
            Button("Verlassen", role: .destructive) { Task { await leave() } }
        } message: {
            Text("Gemeinsame \(Wording.baskets) bleiben als eigene \(Wording.baskets) erhalten.")
        }
        .alert(editingBasketID == nil ? Wording.newGroupBasket : "Gemeinsamen Korb umbenennen", isPresented: $editsBasket) {
            TextField("Name des Korbs", text: $basketDraft)
            Button("Abbrechen", role: .cancel) {}
            Button(editingBasketID == nil ? "Anlegen" : "Speichern") { Task { await saveBasket() } }
                .disabled(basketDraft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        .refreshable { await model.syncBaskets() }
        .alert("Dein Name in der Gruppe", isPresented: $showsRename) {
            TextField("Name", text: $draft)
            Button("Abbrechen", role: .cancel) {}
            Button("Speichern") { Task { await rename() } }
        } message: {
            Text("So sehen dich die anderen, z. B. „von \(draft.isEmpty ? "Anna" : draft)“ an Artikeln.")
        }
    }

    @ViewBuilder
    private func content(_ group: Household) -> some View {
        Text("\(group.kindLabel) · \(memberLimitText)")
            .korbloText(.body)
            .foregroundStyle(AppColors.inkSecondary)
        KorbloGroup("Mitglieder (\(members.count))") {
            ForEach(members, id: \.userID) { member in
                KorbloRow(member.userID == model.account.user?.id ? "\(member.displayName) (du)" : member.displayName,
                          badge: member.isAdmin ? "Admin" : nil) {
                    Text(SharedBasketText.initials(member.displayName))
                        .font(.custom("Fredoka-Bold", fixedSize: 13))
                        .foregroundStyle(AppColors.accent)
                        .frame(width: 30, height: 30)
                        .background(AppColors.soft, in: Circle())
                        .accessibilityHidden(true)
                }
            }
            GroupInviteRow(model: model, group: group)
        }
        let baskets = model.baskets(in: householdID)
        KorbloGroup(Wording.sharedBaskets, footer: basketLimitText(count: baskets.count)) {
            ForEach(baskets) { basket in
                Button {
                    model.selectBasket(basket.id)
                    model.selectedTab = .list
                    onOpenBasket?()
                } label: {
                    KorbloRow(basket.name, subtitle: basketSubtitle(basket), systemImage: "basket",
                              tint: AppColors.tintOrange, chevron: true)
                }
                .buttonStyle(.profileRow)
                if model.canRenameGroupBasket(basket) {
                    Button { editBasket(basket) } label: {
                        KorbloRow("Umbenennen", systemImage: "pencil", tint: AppColors.tintTeal)
                    }
                    .buttonStyle(.profileRow)
                    .accessibilityLabel("„\(basket.name)“ umbenennen")
                }
            }
            Button { editBasket(nil) } label: {
                KorbloRow(Wording.newGroupBasket, systemImage: "plus", tint: AppColors.tintGreen, divider: false)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("group.basket.create")
        }
        KorbloGroup {
            Button {
                draft = me?.displayName ?? ""
                showsRename = true
            } label: {
                KorbloRow("Dein Name in der Gruppe", systemImage: "person.text.rectangle", tint: AppColors.tintTeal,
                          detail: me?.displayName, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("group.rename")
            Button { confirmsLeave = true } label: {
                KorbloRow("Gruppe verlassen", systemImage: "rectangle.portrait.and.arrow.right", tint: AppColors.danger,
                          danger: true, divider: false)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("group.leave")
        }
        GroupFailureView(failure: failure)
    }

    /// „2 von 2 Personen · bis 6 mit Plus“ bzw. „3 von 6 Personen“ (wie Android `memberLimitText`).
    private var memberLimitText: String {
        guard let limit else { return "bis zu 6 Personen" }
        let text = "\(members.count) von \(limit.memberLimit) Personen"
        return limit.plus || limit.memberLimit >= 6 ? text : "\(text) · bis 6 mit Plus"
    }

    private func basketSubtitle(_ basket: SavedBasket) -> String {
        let count = Wording.articleCount(basket.products.count)
        return basket.link?.readOnly == true ? "\(count) · Nur lesen, mit Plus wieder bearbeitbar" : count
    }

    private func basketLimitText(count: Int) -> String {
        guard let listLimit = limit?.listLimit else { return count == 1 ? "1 gemeinsamer Korb" : "\(count) gemeinsame Körbe" }
        return "\(max(count, limit?.lists ?? 0)) von \(listLimit) gemeinsamen Körben. Weitere Körbe mit Korblo Plus."
    }

    private func editBasket(_ basket: SavedBasket?) {
        editingBasketID = basket?.id
        basketDraft = basket?.name ?? pendingCreation?.name ?? ""
        editsBasket = true
    }

    private func saveBasket() async {
        guard !isWorking else { return }
        let name = SavedBasket.displayName(basketDraft)
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            if let editingBasketID {
                try await model.renameGroupBasket(editingBasketID, to: name, in: householdID)
            } else {
                let request = pendingCreation.flatMap { $0.name == name ? $0 : nil } ?? BasketCreation(name: name)
                pendingCreation = request
                try await model.createGroupBasket(request.id, name: request.name, in: householdID)
                pendingCreation = nil
            }
        } catch is CancellationError {
            return
        } catch {
            failure = error.groupFailure
        }
    }

    private func rename() async {
        guard let user = model.account.user else { return }
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do { try await model.groups.rename(in: householdID, userID: user.id, to: draft) }
        catch { failure = error.groupFailure }
    }

    private func leave() async {
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            try await model.leaveGroup(householdID)
            dismiss()
        } catch {
            failure = error.groupFailure
        }
    }
}

/// Einladungsaktion für die Gruppen- und die Korbübersicht.
struct GroupInviteRow: View {
    let model: PriceListModel
    let group: Household
    @State private var isInviting = false
    @State private var failure: GroupFailure?

    var body: some View {
        let overview = model.groups.overview
        if overview.isFull(group.id) {
            if overview.limits[group.id]?.plus == false {
                NavigationLink { PlusScreen() } label: {
                    KorbloRow("Gruppe ist voll", subtitle: "Bis 6 Personen mit Korblo Plus", systemImage: "crown",
                              tint: AppColors.tintOrange, chevron: true, divider: false)
                }
                .buttonStyle(.profileRow)
            }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                Button { Task { await invite() } } label: {
                    KorbloRow(Wording.inviteMember, subtitle: "Link per Nachricht teilen", systemImage: "person.badge.plus",
                              tint: AppColors.tintViolet, divider: false)
                }
                .buttonStyle(.profileRow)
                .disabled(isInviting)
                .accessibilityIdentifier("group.invite")
                GroupFailureView(failure: failure)
            }
        }
    }

    private func invite() async {
        guard !isInviting else { return }
        isInviting = true
        failure = nil
        defer { isInviting = false }
        do {
            shareInvite(code: try await model.groups.createInvite(for: group.id), group: group)
        } catch {
            failure = error.groupFailure
        }
    }
}

/// „Einladungscode eingeben“: Code (oder eingefügter Link) prüfen, Gruppe ansehen, mit eigenem Namen beitreten.
struct JoinGroupScreen: View {
    let model: PriceListModel
    /// Nach „Zum gemeinsamen Korb“ (z. B. das Teilen-Blatt schließen).
    var onOpenBasket: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var code = ""
    @State private var displayName = ""
    @State private var preview: InvitePreview?
    @State private var joined: InvitePreview?
    @State private var isWorking = false
    @State private var failure: GroupFailure?
    @State private var showsLogin = false

    var body: some View {
        ProfilePage(spacing: Metrics.Space.four) {
            if model.account.user == nil {
                GroupsSignedOut { showsLogin = true }
            } else if let joined {
                success(joined)
            } else {
                form
            }
        }
        .disabled(isWorking)
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(Wording.enterInviteCode)
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $showsLogin) { LoginScreen(account: model.account, purpose: .groups) }
        .onChange(of: model.account.user?.id) { _, user in if user != nil { showsLogin = false } }
        .task(id: model.account.user?.id) {
            if displayName.isEmpty { displayName = GroupDefaults.displayName(email: model.account.user?.email) }
        }
    }

    @ViewBuilder
    private var form: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            label("Einladungscode")
            TextField("ABCD2345", text: $code)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .profileInput()
                .accessibilityLabel("Einladungscode")
                .accessibilityIdentifier("join.code")
                .onChange(of: code) { _, value in
                    let clean = GroupInvite.code(from: value)
                    if clean != value { code = clean }
                    preview = nil
                }
            Text("8 Zeichen aus der Einladung. Du kannst auch den ganzen Link einfügen.")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
        }
        if let preview {
            VStack(spacing: Metrics.Space.one) {
                Text(preview.emoji).font(.system(size: 36))
                Text(preview.name).korbloText(.sectionTitle).foregroundStyle(AppColors.ink)
                Text("\(Household(id: preview.householdID, name: preview.name, kind: preview.kind).kindLabel) · "
                     + (preview.memberCount == 1 ? "1 Mitglied" : "\(preview.memberCount) Mitglieder"))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .frame(maxWidth: .infinity)
            .korbloCard()
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                label("Dein Name in der Gruppe")
                TextField("z. B. Anna", text: $displayName)
                    .textInputAutocapitalization(.words)
                    .profileInput()
                    .accessibilityLabel("Dein Name in der Gruppe")
            }
            Button(isWorking ? "Wird beigetreten …" : "Beitreten") { Task { await join() } }
                .buttonStyle(.korbloPrimary)
                .disabled(displayName.trimmingCharacters(in: .whitespaces).isEmpty)
                .accessibilityIdentifier("join.confirm")
        } else {
            Button(isWorking ? "Wird geprüft …" : "Code prüfen") { Task { await check() } }
                .buttonStyle(.korbloPrimary)
                .disabled(!GroupInvite.isComplete(code))
                .accessibilityIdentifier("join.check")
        }
        GroupFailureView(failure: failure)
    }

    @ViewBuilder
    private func success(_ group: InvitePreview) -> some View {
        ProfileNote("Die gemeinsamen \(Wording.baskets) findest du im \(Wording.basket) unter „Körbe verwalten“.",
                    title: "Du bist jetzt in „\(group.name)“", systemImage: "checkmark.circle", tone: .green)
        if let basket = model.baskets(in: group.householdID).first {
            Button("Zum gemeinsamen \(Wording.basket)") {
                model.selectBasket(basket.id)
                model.selectedTab = .list
                onOpenBasket?()
            }
            .buttonStyle(.korbloPrimary)
        }
        Button("Fertig") { if let onOpenBasket { onOpenBasket() } else { dismiss() } }
            .buttonStyle(.korbloSecondary)
    }

    private func label(_ text: String) -> some View {
        Text(text.uppercased(with: Locale(identifier: "de_DE")))
            .tracking(0.4)
            .korbloText(13, .bold, relativeTo: .footnote)
            .foregroundStyle(AppColors.inkSecondary)
    }

    private func check() async {
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            preview = try await model.groups.preview(code: code)
            if preview == nil { failure = .invalidCode }
        } catch {
            failure = error.groupFailure
        }
    }

    private func join() async {
        guard let preview else { return }
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            _ = try await model.joinGroup(code: code, displayName: displayName)
            joined = preview
        } catch {
            failure = error.groupFailure
        }
    }
}
