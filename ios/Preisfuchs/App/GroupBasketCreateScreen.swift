import PreisfuchsData
import SwiftUI

/// Ein Formular für beide Einstiege. Bei einem Fehler bleiben der Name und die ID desselben Versuchs erhalten.
struct GroupBasketCreateScreen: View {
    let model: PriceListModel
    let group: Household
    var onCreated: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var draft = ""
    @State private var request: Creation?
    @State private var isWorking = false
    @State private var failure: GroupFailure?

    private struct Creation {
        let id = UUID()
        let name: String
    }

    private var name: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ProfilePage(spacing: Metrics.Space.four) {
            Text("Gruppe \(group.name)")
                .korbloText(.sectionTitle)
                .foregroundStyle(AppColors.ink)
                .accessibilityIdentifier("group.basket.target")
            TextField("Name des Korbs", text: $draft)
                .textFieldStyle(.roundedBorder)
                .accessibilityIdentifier("group.basket.name")
                .disabled(isWorking)
            Button("Erstellen") { Task { await create() } }
                .buttonStyle(.korbloPrimary)
                .disabled(name.isEmpty || isWorking)
                .accessibilityIdentifier("group.basket.submit")
            if isWorking { ProgressView("Korb wird erstellt …") }
            GroupFailureView(failure: failure)
        }
        .navigationTitle(LocalizedStringKey(Wording.newGroupBasket))
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(isWorking)
        .interactiveDismissDisabled(isWorking)
    }

    private func create() async {
        guard !isWorking, !name.isEmpty else { return }
        let name = SavedBasket.displayName(name)
        let attempt = request.flatMap { $0.name == name ? $0 : nil } ?? Creation(name: name)
        request = attempt
        isWorking = true
        failure = nil
        defer { isWorking = false }

        do {
            let basket = try await model.createGroupBasket(attempt.id, name: attempt.name, in: group.id)
            model.selectBasket(basket)
            model.selectedTab = .list
            if let onCreated { onCreated() } else { dismiss() }
        } catch is CancellationError {
            return
        } catch {
            failure = error.groupFailure
        }
    }
}
