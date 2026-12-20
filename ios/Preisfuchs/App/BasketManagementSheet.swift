import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct BasketManagementSheet: View {
    let model: PriceListModel
    var onOpen: () -> Void = {}
    @Environment(\.dismiss) private var dismiss
    @State private var showsName = false
    @State private var draft = ""
    @State private var editing: UUID?
    @State private var deleting: SavedBasket?
    @State private var showsSharing = false

    private var groups: [Household] {
        model.account.user == nil ? [] : model.groups.households
    }

    var body: some View {
        NavigationStack {
            List {
                Section(Wording.ownBaskets) {
                    Button(action: { editName(nil) }) { Label("Neuer Korb", systemImage: "plus") }
                        .accessibilityIdentifier("basket.create")
                        .listRowBackground(AppColors.card)
                    ForEach(model.savedBaskets.baskets.filter { !model.isShared($0) }) { basket in
                        basketRow(basket)
                    }
                }
                Section(Wording.sharedBaskets) {
                    if groups.isEmpty {
                        Button {
                            // Dieselbe Anmeldung und Gruppenauswahl wie beim Teilen im Korb.
                            showsSharing = true
                        } label: {
                            Label(Wording.groups, systemImage: "person.2")
                        }
                        .accessibilityIdentifier("basket.shareTogether")
                        .listRowBackground(AppColors.card)
                    }
                    ForEach(groups) { group in
                        let baskets = model.baskets(in: group.id)
                        NavigationLink {
                            GroupDetailScreen(model: model, householdID: group.id, onOpenBasket: openActiveBasket)
                        } label: {
                            VStack(alignment: .leading) {
                                Text("\(group.emoji) \(group.name)").fontWeight(.semibold)
                                Text(groupDetail(group, basketCount: baskets.count))
                                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                            }
                        }
                        .accessibilityIdentifier("basket.group.\(group.id.uuidString)")
                        .listRowBackground(AppColors.card)
                        ForEach(baskets) { basket in basketRow(basket) }
                        GroupInviteRow(model: model, group: group)
                            .listRowInsets(EdgeInsets())
                            .listRowBackground(AppColors.card)
                    }
                    ForEach(unmatchedBaskets) { basket in basketRow(basket) }
                    NavigationLink {
                        JoinGroupScreen(model: model, onOpenBasket: { dismiss() })
                    } label: {
                        Label(Wording.enterInviteCode, systemImage: "ticket")
                    }
                    .accessibilityIdentifier("basket.join")
                    .listRowBackground(AppColors.card)
                }
                if let message = model.basketSyncMessage {
                    Text(message).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .scrollContentBackground(.hidden)
            .korbloScreen()
            .navigationTitle(Wording.manageBaskets)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
            }
            .alert(editing == nil ? "Neuer Korb" : "Korb umbenennen", isPresented: $showsName) {
                TextField("Name", text: $draft)
                Button("Abbrechen", role: .cancel) {}
                Button("Speichern") {
                    if let editing { model.renameBasket(editing, to: draft) }
                    else { model.createBasket(name: draft) }
                }
            }
            .confirmationDialog("Korb löschen?", isPresented: Binding(
                get: { deleting != nil }, set: { if !$0 { deleting = nil } }
            ), presenting: deleting) { basket in
                Button("„\(basket.name)“ löschen", role: .destructive) { model.deleteBasket(basket.id) }
            }
            .sheet(isPresented: $showsSharing) {
                ShareBasketSheet(model: model, basketID: model.activeBasket.id)
            }
        }
        .presentationDragIndicator(.visible)
    }

    private var unmatchedBaskets: [SavedBasket] {
        let ids = Set(groups.map(\.id))
        return model.savedBaskets.baskets.filter { basket in
            model.sharedGroupID(of: basket).map { !ids.contains($0) } ?? false
        }
    }

    private func basketRow(_ basket: SavedBasket) -> some View {
        HStack {
            Button {
                model.selectBasket(basket.id)
                openActiveBasket()
            } label: {
                VStack(alignment: .leading) {
                    Text(basket.name).fontWeight(.semibold)
                    Text(detail(basket))
                        .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
                .frame(maxWidth: .infinity, minHeight: Metrics.touch, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(basket.name)
            .accessibilityValue(detail(basket))
            .accessibilityAddTraits(basket.id == model.activeBasket.id ? .isSelected : [])
            if basket.id == model.activeBasket.id {
                Image(systemName: "checkmark").foregroundStyle(AppColors.accent).accessibilityHidden(true)
            }
            if model.canManageBasket(basket) || !basket.products.isEmpty {
                Menu {
                    if !basket.products.isEmpty {
                        Button(Wording.copyBasketForShopping) {
                            if model.copyBasketForShopping(basket.id) { openActiveBasket() }
                        }
                        .accessibilityIdentifier("basket.copyForShopping")
                    }
                    if model.canManageBasket(basket) {
                        Button("Umbenennen") { editName(basket) }
                        if model.savedBaskets.baskets.count > 1 {
                            Button("Korb löschen", role: .destructive) { deleting = basket }
                        }
                    }
                } label: {
                    Image(systemName: "ellipsis").frame(width: Metrics.touch, height: Metrics.touch)
                }
                .accessibilityLabel("Aktionen für \(basket.name)")
            }
        }
        .listRowBackground(AppColors.card)
    }

    private func detail(_ basket: SavedBasket) -> String {
        var parts = [Wording.articleCount(basket.products.count)]
        if let group = model.sharedGroupID(of: basket) {
            parts.append(model.groups.overview.group(group)?.name ?? Wording.sharedBasket)
            let names = model.partners(of: basket).map(\.displayName)
            if let together = SharedBasketText.together(names) { parts.append(together) }
            if basket.link?.readOnly == true { parts.append("Nur lesen") }
        }
        return parts.joined(separator: " · ")
    }

    private func groupDetail(_ group: Household, basketCount: Int) -> String {
        let members = model.groups.overview.members(of: group.id).count
        let people = members == 1 ? "1 Mitglied" : "\(members) Mitglieder"
        let baskets = basketCount == 1 ? "1 gemeinsamer Korb" : "\(basketCount) gemeinsame Körbe"
        return "\(people) · \(baskets)"
    }

    private func openActiveBasket() {
        model.selectedTab = .list
        onOpen()
        dismiss()
    }

    private func editName(_ basket: SavedBasket?) {
        editing = basket?.id
        draft = basket?.name ?? ""
        showsName = true
    }
}
