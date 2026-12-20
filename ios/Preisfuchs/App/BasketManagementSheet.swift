import PreisfuchsDomain
import SwiftUI

struct BasketManagementSheet: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @State private var showsName = false
    @State private var draft = ""
    @State private var editing: UUID?
    @State private var deleting: SavedBasket?

    var body: some View {
        NavigationStack {
            List {
                ForEach(model.savedBaskets.baskets) { basket in
                    HStack {
                        Button {
                            model.selectBasket(basket.id)
                            dismiss()
                        } label: {
                            VStack(alignment: .leading) {
                                Text(basket.name).fontWeight(.semibold)
                                Text(detail(basket))
                                    .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                            }
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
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
                                        if model.copyBasketForShopping(basket.id) { dismiss() }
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
                                Image(systemName: "ellipsis").frame(width: 44, height: 44)
                            }
                            .accessibilityLabel("Aktionen für \(basket.name)")
                        }
                    }
                    .listRowBackground(AppColors.card)
                }
                if let message = model.basketSyncMessage {
                    Text(message).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
            }
            .scrollContentBackground(.hidden)
            .korbloScreen()
            .navigationTitle("Körbe verwalten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button(action: { editName(nil) }) { Label("Neuer Korb", systemImage: "plus") }
                        .accessibilityIdentifier("basket.create")
                }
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
        }
        .presentationDragIndicator(.visible)
    }

    /// „4 Artikel“, bei gemeinsamen Körben mit „Gemeinsam mit Anna“ bzw. der Gruppe und ggf. „Nur lesen“.
    private func detail(_ basket: SavedBasket) -> String {
        var parts = [Wording.articleCount(basket.products.count)]
        if let group = model.sharedGroupID(of: basket) {
            let names = model.partners(of: basket).map(\.displayName)
            parts.append(SharedBasketText.together(names)
                ?? model.groups.overview.group(group).map { "In „\($0.name)“" } ?? Wording.sharedBasket)
            if basket.link?.readOnly == true { parts.append("Nur lesen") }
        }
        return parts.joined(separator: " · ")
    }

    private func editName(_ basket: SavedBasket?) {
        editing = basket?.id
        draft = basket?.name ?? ""
        showsName = true
    }
}
