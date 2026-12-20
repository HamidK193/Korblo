import Foundation
import Observation
import PreisfuchsData
import SwiftUI

/// Einmalige Anfrage pro geöffnetem Link. Der Code bleibt bis zum Abschluss oder Schließen im Speicher.
@MainActor
@Observable
final class GroupInvitation: Identifiable {
    enum Phase: Equatable {
        case waiting, joining, failed(GroupFailure), joined(UUID)
    }

    nonisolated let id = UUID()
    let code: String
    private var userID: UUID?
    private var phase = Phase.waiting
    @ObservationIgnored private var attemptID: UUID?
    @ObservationIgnored private var verifiedGroup: UUID?

    init(code: String) { self.code = code }

    func phase(for userID: UUID) -> Phase {
        self.userID == userID ? phase : .waiting
    }

    func open(using model: PriceListModel, retry: Bool = false) async {
        guard let user = model.account.user else { return }
        if user.id != userID {
            userID = user.id
            verifiedGroup = nil
            phase = .waiting
        }
        switch phase {
        case .waiting: break
        case .failed(let failure) where retry && failure != .invalidCode: break
        default: return
        }

        let attempt = UUID()
        attemptID = attempt
        phase = .joining
        do {
            let group = try await model.acceptGroupInvite(code, for: user, verifiedGroup: verifiedGroup) { householdID in
                if attemptID == attempt { verifiedGroup = householdID }
            }
            guard attemptID == attempt else { return }
            phase = .joined(group)
        } catch {
            guard attemptID == attempt else { return }
            phase = error is CancellationError || Task.isCancelled ? .waiting : .failed(error.groupFailure)
        }
    }
}

struct GroupInvitationSheet: View {
    let model: PriceListModel
    let invitation: GroupInvitation
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            if let user = model.account.user {
                switch invitation.phase(for: user.id) {
                case .joined(let householdID):
                    GroupDetailScreen(model: model, householdID: householdID, onOpenBasket: { dismiss() })
                        .toolbar { closeButton }
                case let .failed(failure):
                    invitationStatus {
                        GroupFailureView(failure: failure)
                        if failure == .network || failure == .server {
                            Button("Erneut versuchen") { Task { await invitation.open(using: model, retry: true) } }
                                .buttonStyle(.korbloPrimary)
                        }
                    }
                case .waiting, .joining:
                    invitationStatus { ProgressView("Einladung wird geprüft …") }
                }
            } else {
                LoginScreen(account: model.account, purpose: .groups)
                    .toolbar { closeButton }
            }
        }
        .task(id: model.account.user?.id) { await invitation.open(using: model) }
        .presentationDragIndicator(.visible)
    }

    private func invitationStatus<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        ProfilePage { content() }
            .navigationTitle("Einladung zur Gruppe")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { closeButton }
    }

    private var closeButton: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
    }
}
