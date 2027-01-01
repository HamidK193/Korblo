import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Blatt „Korb teilen“ (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“, Punkt 2): zuerst der gemeinsame
/// Weg „Gemeinsam bearbeiten“, darunter „Als Kopie senden“ (Link wie Web und Android, ohne Konto).
/// Ohne Konto führt „Gemeinsam bearbeiten“ zur Anmeldung und danach direkt weiter.
struct ShareBasketSheet: View {
    let model: PriceListModel
    let basketID: UUID
    /// „Jemanden einladen“ aus der Hinweis-Karte: startet „Gemeinsam bearbeiten“ gleich beim Öffnen.
    var startsTogether = false
    @Environment(\.dismiss) private var dismiss
    @Environment(\.appLanguage) private var language
    @State private var isWorking = false
    @State private var failure: GroupFailure?
    @State private var choices: [Household] = []
    @State private var showsLogin = false
    @State private var resumesAfterLogin = false
    @State private var started = false

    private var basket: SavedBasket {
        model.savedBaskets.baskets.first { $0.id == basketID } ?? model.activeBasket
    }

    private var group: Household? {
        model.sharedGroupID(of: basket).flatMap { model.groups.overview.group($0) }
    }

    var body: some View {
        NavigationStack {
            ProfilePage(spacing: Metrics.Space.five) {
                header
                if !choices.isEmpty {
                    groupChoice
                } else {
                    togetherSection
                }
                copySection
                KorbloGroup {
                    NavigationLink {
                        JoinGroupScreen(model: model) { dismiss() }
                    } label: {
                        KorbloRow(Wording.enterInviteCode, systemImage: "ticket", tint: AppColors.tintBlue,
                                  chevron: true, divider: false)
                    }
                    .buttonStyle(.profileRow)
                    .accessibilityIdentifier("share.joinCode")
                }
            }
            .disabled(isWorking)
            .overlay { if isWorking { ProgressView().tint(AppColors.accent) } }
            .navigationTitle(LocalizedStringKey(Wording.shareBasket))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
            }
            .navigationDestination(isPresented: $showsLogin) {
                LoginScreen(account: model.account, purpose: .groups)
            }
        }
        .onChange(of: model.account.user?.id) { _, user in
            guard user != nil, resumesAfterLogin else { return }
            resumesAfterLogin = false
            showsLogin = false
            Task { await together(nil) }
        }
        .task {
            guard startsTogether, !started else { return }
            started = true
            await together(nil)
        }
        .presentationDragIndicator(.visible)
    }

    // MARK: Teile

    private var header: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Text(basket.name)
                .korbloText(.sectionTitle)
                .foregroundStyle(AppColors.ink)
            Text(language.itemCount(basket.products.count))
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
            if let group {
                let names = model.partners(of: basket).map(\.displayName)
                if names.isEmpty {
                    Text("In „\(group.name)“. Noch ist niemand dabei.")
                        .korbloText(.body)
                        .foregroundStyle(AppColors.ink)
                } else {
                    SharedWithLine(names: names)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var togetherSection: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Button { Task { await together(nil) } } label: {
                Label(LocalizedStringKey(group == nil ? Wording.shareTogether : Wording.inviteSomeone), systemImage: "person.2.fill")
            }
            .buttonStyle(.korbloPrimary)
            .accessibilityHint(LocalizedStringKey(Wording.shareTogetherText))
            .accessibilityIdentifier("share.together")
            Text(LocalizedStringKey(Wording.shareTogetherText))
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
            failureView
        }
    }

    /// Mehrere Gruppen: In welche kommt der Korb?
    private var groupChoice: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            KorbloGroup("In welche Gruppe?") {
                ForEach(Array(choices.enumerated()), id: \.element.id) { index, household in
                    Button { Task { await together(household.id) } } label: {
                        KorbloRow("\(household.emoji) \(household.name)", verbatimTitle: true,
                                  subtitle: language.memberCount(model.groups.overview.members(of: household.id).count),
                                  chevron: true, divider: index < choices.count - 1)
                    }
                    .buttonStyle(.profileRow)
                }
            }
            Button("Abbrechen") { choices = [] }
                .buttonStyle(.korbloSecondaryCompact)
            failureView
        }
    }

    @ViewBuilder
    private var copySection: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            if let url = shareURL {
                ShareLink(item: url, subject: Text("Korb von Korblo"), message: Text("Mein Korb bei Korblo")) {
                    Label(LocalizedStringKey(Wording.shareCopy), systemImage: "square.and.arrow.up")
                }
                .buttonStyle(.korbloSecondary)
                .accessibilityHint(LocalizedStringKey(Wording.shareCopyText))
                .accessibilityIdentifier("share.copy")
            } else {
                Button {} label: { Label(LocalizedStringKey(Wording.shareCopy), systemImage: "square.and.arrow.up") }
                    .buttonStyle(.korbloSecondary)
                    .disabled(true)
                    .accessibilityIdentifier("share.copy")
            }
            Text(LocalizedStringKey(shareURL == nil ? "Der Korb ist noch leer." : Wording.shareCopyText))
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    @ViewBuilder
    private var failureView: some View {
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
                    .accessibilityIdentifier("share.failure")
            }
        }
    }

    // MARK: Aktionen

    private func together(_ chosen: UUID?) async {
        guard model.account.user != nil else {
            resumesAfterLogin = model.account.isAvailable
            showsLogin = true
            return
        }
        isWorking = true
        failure = nil
        defer { isWorking = false }
        do {
            switch try await model.shareTogether(basketID, group: chosen) {
            case .chooseGroup(let households):
                choices = households
            case let .invite(code, group):
                choices = []
                shareInvite(code: code, group: group, language: language)
            }
        } catch is CancellationError {
        } catch {
            failure = error.groupFailure
        }
    }

    /// Gleicher Link wie Web und Android (`ListShareLink`): öffnet eine Kopie des Korbs in der Web-App.
    private var shareURL: URL? {
        ListShareLink.url(items: basket.products.map { product in
            (id: product.id, quantity: basket.progress.quantities[product.id] ?? 1)
        })
    }
}
