import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct BasketManagementSheet: View {
    let model: PriceListModel
    var onOpen: () -> Void = {}
    @Environment(\.dismiss) private var dismiss
    @Environment(\.appLanguage) private var language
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
                Section(LocalizedStringKey(Wording.ownBaskets)) {
                    Button(action: { editName(nil) }) { Label("Neuer Korb", systemImage: "plus") }
                        .accessibilityIdentifier("basket.create")
                        .listRowBackground(AppColors.card)
                    ForEach(model.savedBaskets.baskets.filter { !model.isShared($0) }) { basket in
                        basketRow(basket)
                    }
                }
                ForEach(groups) { group in groupSection(group) }
                if !unmatchedBaskets.isEmpty {
                    Section(LocalizedStringKey(Wording.sharedBaskets)) {
                        ForEach(unmatchedBaskets) { basket in basketRow(basket) }
                    }
                }
                Section {
                    if groups.isEmpty {
                        Button { showsSharing = true } label: { Label(LocalizedStringKey(Wording.groups), systemImage: "person.2") }
                            .accessibilityIdentifier("basket.shareTogether")
                            .listRowBackground(AppColors.card)
                    }
                    NavigationLink {
                        JoinGroupScreen(model: model, onOpenBasket: { dismiss() })
                    } label: {
                        Label(LocalizedStringKey(Wording.enterInviteCode), systemImage: "ticket")
                    }
                    .accessibilityIdentifier("basket.join")
                    .listRowBackground(AppColors.card)
                }
                if let message = model.basketSyncMessage {
                    Text(LocalizedStringKey(message)).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .scrollContentBackground(.hidden)
            .korbloScreen()
            .navigationTitle(LocalizedStringKey(Wording.manageBaskets))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
            }
            .alert(LocalizedStringKey(editing == nil ? "Neuer Korb" : "Korb umbenennen"), isPresented: $showsName) {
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

    private func groupSection(_ group: Household) -> some View {
        let baskets = model.baskets(in: group.id)
        return Section {
            NavigationLink {
                GroupDetailScreen(model: model, householdID: group.id, onOpenBasket: openActiveBasket)
            } label: {
                VStack(alignment: .leading) {
                    Text("\(group.emoji) \(group.name)").fontWeight(.semibold)
                    Text(groupDetail(group, basketCount: baskets.count))
                        .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .accessibilityLabel("Gruppe \(group.name)")
            .accessibilityValue(groupDetail(group, basketCount: baskets.count))
            .accessibilityIdentifier("basket.group.\(group.id.uuidString)")
            .listRowBackground(AppColors.card)
            ForEach(baskets) { basket in
                basketRow(basket)
            }
            NavigationLink {
                GroupBasketCreateScreen(model: model, group: group, onCreated: openActiveBasket)
            } label: {
                Label("Neuer Korb", systemImage: "plus")
                    .foregroundStyle(AppColors.accent)
            }
            .accessibilityLabel("Neuer Korb in \(group.name)")
            .accessibilityIdentifier("basket.group.create.\(group.id.uuidString)")
            .listRowBackground(AppColors.card)
            GroupInviteRow(model: model, group: group)
                .listRowInsets(EdgeInsets())
                .listRowBackground(AppColors.card)
        }
    }

    private func basketRow(_ basket: SavedBasket) -> some View {
        let active = basket.id == model.activeBasket.id
        return Button {
            model.selectBasket(basket.id)
            openActiveBasket()
        } label: {
            HStack(spacing: Metrics.Space.three) {
                VStack(alignment: .leading) {
                    Text(basket.name).fontWeight(.semibold)
                    Text(detail(basket))
                        .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if active {
                    Image(systemName: "checkmark").foregroundStyle(AppColors.accent)
                        .accessibilityHidden(true)
                }
                Image(systemName: "chevron.right").foregroundStyle(AppColors.inkSecondary)
                    .accessibilityHidden(true)
            }
            .frame(minHeight: Metrics.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("basket.overview.row.\(basket.id.uuidString)")
        .accessibilityLabel(basket.name)
        .accessibilityValue(detail(basket))
        .accessibilityHint("Öffnet den Korb")
        .accessibilityAddTraits(active ? .isSelected : [])
        .contextMenu { basketActions(basket) }
        .listRowBackground(AppColors.card)
    }

    @ViewBuilder
    private func basketActions(_ basket: SavedBasket) -> some View {
        if !basket.products.isEmpty {
            Button(LocalizedStringKey(Wording.copyBasketForShopping)) {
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
    }

    private func detail(_ basket: SavedBasket) -> String {
        var parts = [language.itemCount(basket.products.count)]
        if let group = model.sharedGroupID(of: basket) {
            parts.append(model.groups.overview.group(group)?.name ?? language.text(Wording.sharedBasket))
            let names = model.partners(of: basket).map(\.displayName)
            if let together = language.sharedWith(names) { parts.append(together) }
            if basket.link?.readOnly == true { parts.append(language.text("Nur lesen")) }
        }
        return parts.joined(separator: " · ")
    }

    private func groupDetail(_ group: Household, basketCount: Int) -> String {
        let members = model.groups.overview.members(of: group.id).count
        let people = language.memberCount(members)
        let baskets = language.sharedBasketCount(basketCount)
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
